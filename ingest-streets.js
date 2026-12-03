// Named streets from OpenStreetMap (Geofabrik ZA extract). Touches only the streets table
// of the generation. Labels and search only — never harvest cells.
//
// One row per street per FLOOR CELL: OSM splits a road into many ways, so ways are merged by
// normalised name (street-name.js) within each floor cell and clipped to it. That disambiguates
// the hundreds of "Main Road"s by the cell stack they sit in, and keeps street_id stable across
// OSM edits that only re-split ways. The floor layer must be loaded first; its ids are
// deterministic, so re-running the boundary ingest does not orphan streets.
//
// WHICH KIND IS THE FLOOR IS DECLARED, in cell-tier.js, and until 3 December 2026 it was the
// literal `'subplace'` three times in this file. South Africa's floor is a census sub-place and
// Zimbabwe's is a ward -- the ward is ADM3 there and the country has no finer tier from any
// provider -- so a literal here meant Zimbabwe could not have streets at all without either
// lying about its tiers or editing a published method file. The error it printed,
// `run the subplace ingest first`, was advice no Zimbabwean pack could act on: there is no
// subplace ingest that would do anything for it.
//
// THE `sp_` NAMES BELOW AND IN THE SCHEMA ARE LEFT ALONE. `streets.sp_area_id`, `sp_parts`,
// `sp_code`, `ways_outside_sp` -- they are a published column name, a host-visible response
// field and a pack_meta key, and renaming them to say `cell` would be a contract change that
// buys nothing a comment cannot. They mean "the floor cell"; for South Africa that is still
// literally an SP.
//
// osmium-tool filters and exports the extract (GDAL was rejected for host DNS; do not reintroduce).
// OSM changes daily and Geofabrik's "latest" moves, so the pbf's sha256 and OSM replication
// timestamp go into pack_meta. Pin a dated extract with STREETS_PBF_URL to reproduce a pack.
// The method is published (ODbL 4.6) at github.com/daniel-kruger-rsa/fascia-places-streets:
// republish this file and street-name.js there whenever either changes.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const readline = require("readline");
const { execFileSync } = require("child_process");
const { connect } = require("./db");
const { assertCountryMatchesGeneration } = require("./country-guard");
const { recordSource } = require("./pack-meta");
const { normaliseStreetName } = require("./street-name");
const { assertFloorLoaded } = require("./cell-tier");
const { vintagesFor } = require("./vintages");
const { OSM_ODBL } = require("./attribution");

const generation = process.env.PACK_GENERATION || "mdb-zaf-2020";
// A generation belongs to a country; this source covers one.
const country = (process.env.PACK_COUNTRY || "ZA").toUpperCase();
const cacheDir = process.env.PACK_CACHE || "/packs/cache";
const PBF_URL = process.env.STREETS_PBF_URL || "https://download.geofabrik.de/africa/south-africa-latest.osm.pbf";

// highway values that are streets people name and navigate by, most significant first.
// The order ranks the representative class when ways of different classes merge.
// Excluded: footway, path, cycleway, steps, bridleway, corridor, construction, proposed, …
const HIGHWAYS = [
  "motorway", "trunk", "primary", "secondary", "tertiary",
  "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
  "unclassified", "residential", "living_street", "pedestrian", "road", "service", "track",
];

// Unnamed ways are kept too. They never become streets rows, but their length feeds
// area_stats.road_km, the denominator a host needs where OSM has the road and not its name:
// Gauteng has named streets in 96% of sub-places, the Eastern Cape in 12%. Set
// STREETS_ROAD_STATS=0 to skip them and clip only named ways, which is several times faster.
const ROAD_STATS = process.env.STREETS_ROAD_STATS !== "0";

// A street that crosses an SP boundary by less than this (census 2011 lines vs OSM) is not
// listed in that SP — unless the stub is all there is of it.
const MIN_PIECE_M = 25;
const BATCH = 2000;

function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1_000_000) {
    console.log("cached", path.basename(dest));
    return;
  }
  console.log("download", url);
  execFileSync("curl", ["-fL", "--retry", "3", "-o", dest, url], { stdio: "inherit" });
}

function sha256(file) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash("sha256");
    fs.createReadStream(file).on("data", (d) => h.update(d)).on("end", () => resolve(h.digest("hex"))).on("error", reject);
  });
}

function replicationTimestamp(pbf) {
  try {
    const out = execFileSync("osmium", ["fileinfo", "-g", "header.option.osmosis_replication_timestamp", pbf]);
    return out.toString().trim() || null;
  } catch {
    return null;
  }
}

// The curated pin says which extract this generation may hold; the read timestamp says which one
// is on disk. One fact with two copies is this repo's recurring defect, so the second copy earns
// its keep by being a check. Silent where either side is absent: a generation with no pin is the
// normal case for a pack built from `latest`, and an extract with no header timestamp cannot be
// checked against anything.
function assertExtractMatchesPin(curatedSt, streetVintage) {
  if (!curatedSt || !curatedSt.vintage || !streetVintage) return;
  if (curatedSt.vintage === streetVintage) return;
  throw new Error(
    `vintages.js pins ${country}/${generation} lines_streets to the ${curatedSt.vintage} `
    + `extract and this one is ${streetVintage}. Either STREETS_PBF_URL points at the wrong `
    + "extract or vintages.js has not been updated for a new one. Do not load a streets layer "
    + "whose published vintage describes a different download.",
  );
}

async function insertBatch(client, rows) {
  await client.query(
    `INSERT INTO streets_src (osm_id, name, norm_name, highway, geom)
     SELECT o, n, nn, h, ST_SetSRID(ST_GeomFromGeoJSON(g), 4326)
     FROM unnest($1::bigint[], $2::text[], $3::text[], $4::text[], $5::text[]) AS t(o, n, nn, h, g)`,
    [rows.map((r) => r.osm_id), rows.map((r) => r.name), rows.map((r) => r.norm), rows.map((r) => r.highway), rows.map((r) => r.geom)],
  );
}

// Streams the osmium GeoJSONSeq export into the staging table.
async function loadWays(client, seqPath) {
  const rl = readline.createInterface({ input: fs.createReadStream(seqPath), crlfDelay: Infinity });
  let batch = [];
  let read = 0;
  let kept = 0;
  for await (const raw of rl) {
    const line = raw.replace(/^\x1e/, "").trim();
    if (!line) continue;
    read += 1;
    const f = JSON.parse(line);
    const p = f.properties || {};
    const name = String(p.name || "").trim();
    const norm = name ? normaliseStreetName(name) : "";
    const osmId = Number(String(f.id || "").replace(/^w/, ""));
    if (!HIGHWAYS.includes(p.highway) || !Number.isFinite(osmId) || f.geometry?.type !== "LineString") continue;
    if (!norm && !ROAD_STATS) continue;
    batch.push({ osm_id: osmId, name: name || null, norm: norm || null, highway: p.highway, geom: JSON.stringify(f.geometry) });
    kept += 1;
    if (batch.length === BATCH) {
      await insertBatch(client, batch);
      batch = [];
      if (kept % 50_000 === 0) console.log("ways", kept);
    }
  }
  if (batch.length) await insertBatch(client, batch);
  return { read, kept };
}

async function main() {
  const client = await connect(process.env.DATABASE_URL);
  await assertCountryMatchesGeneration(client, country, generation);
  await client.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  // Refuses, names the kinds the pack DOES hold, and names the right ingest per country.
  const floor = await assertFloorLoaded(client, country, generation);
  console.log("floor cell kind", floor.kind, floor.count);

  fs.mkdirSync(cacheDir, { recursive: true });
  const pbf = path.join(cacheDir, path.basename(new URL(PBF_URL).pathname));
  download(PBF_URL, pbf);

  // CROSS-CHECK THE EXTRACT BEFORE DOING ANY WORK WITH IT, and this ran at the END until
  // 3 December 2026 -- after the transaction that rewrites the generation's streets had already
  // COMMITTED. So the one disagreement it exists to catch, a re-ingest against an extract other
  // than the pinned one, threw its error having already replaced every streets row for the
  // generation with the wrong extract's and leaving pack_meta still publishing the old vintage.
  // The refusal was correct and arrived after the damage. The timestamp comes out of the pbf
  // header, which is readable the moment the file is on disk, so there was never a reason to
  // wait: it now fails in about a second, before osmium is invoked and before anything is
  // written. Found while loading Zimbabwe's streets, which is the first pack pinned from the
  // start and therefore the first one where this check could fire at all.
  const replication = replicationTimestamp(pbf);
  const curatedSt = (vintagesFor(country, generation, "lines_streets") || {}).ST || null;
  const streetVintage = replication && /^\d{4}-\d{2}-\d{2}/.test(replication)
    ? replication.slice(0, 10)
    : null;
  assertExtractMatchesPin(curatedSt, streetVintage);
  const highwaysPbf = path.join(cacheDir, "streets-highways.osm.pbf");
  const seqPath = path.join(cacheDir, "streets.geojsonseq");
  const configPath = path.join(cacheDir, "streets-export.json");
  fs.writeFileSync(configPath, JSON.stringify({ linear_tags: true, area_tags: false, include_tags: ["name", "highway"] }));
  console.log("osmium tags-filter");
  execFileSync("osmium", ["tags-filter", pbf, `w/highway=${HIGHWAYS.join(",")}`, "-O", "-o", highwaysPbf], { stdio: "inherit" });
  console.log("osmium export");
  execFileSync(
    "osmium",
    ["export", highwaysPbf, "-c", configPath, "--geometry-types=linestring", "--add-unique-id=type_id", "-f", "geojsonseq", "-O", "-o", seqPath],
    { stdio: "inherit" },
  );

  await client.query(
    `CREATE TEMP TABLE streets_src (osm_id bigint, name text, norm_name text, highway text, geom geometry(LineString, 4326))`,
  );
  const ways = await loadWays(client, seqPath);
  console.log("ways", JSON.stringify(ways));
  await client.query("CREATE INDEX ON streets_src USING GIST (geom)");
  await client.query("ANALYZE streets_src");

  // Subdivided floor cells: large rural cells make ST_Intersects / ST_Intersection slow; the
  // pieces are merged back per cell by the ST_Collect below.
  //
  // FILTERED ON COUNTRY TOO, now that the kind is a parameter. With `kind = 'subplace'` hardcoded
  // the generation alone was enough, because a generation belongs to one country. It still does
  // -- this is belt and braces on a query whose WHERE clause is now built from two variables
  // rather than one, and country-guard.js has already agreed they match.
  await client.query(
    `CREATE TEMP TABLE sp_parts AS
     SELECT area_id, COALESCE(codes->>'sp_code', area_id::text) AS sp_code, ST_Subdivide(geom, 255) AS geom
     FROM areas WHERE generation = $1 AND country = $2 AND kind = $3`,
    [generation, country, floor.kind],
  );
  await client.query("CREATE INDEX ON sp_parts USING GIST (geom)");
  await client.query("ANALYZE sp_parts");

  console.log("clip" + (ROAD_STATS ? " (named and unnamed ways)" : " (named ways only)"));
  await client.query(
    `CREATE TEMP TABLE clipped AS
     SELECT p.area_id, p.sp_code, r.osm_id, r.name, r.norm_name, r.highway,
            CASE WHEN ST_CoveredBy(r.geom, p.geom) THEN r.geom
                 ELSE ST_CollectionExtract(ST_Intersection(r.geom, p.geom), 2) END AS geom
     FROM streets_src r
     JOIN sp_parts p ON ST_Intersects(r.geom, p.geom)`,
  );
  await client.query("DELETE FROM clipped WHERE geom IS NULL OR ST_IsEmpty(geom)");

  console.log("merge");
  await client.query("BEGIN");
  await client.query("DELETE FROM streets WHERE generation = $1", [generation]);
  const inserted = await client.query(
    `WITH pieces AS (
       SELECT area_id, sp_code, osm_id, name, norm_name, highway, geom
       FROM clipped WHERE norm_name IS NOT NULL
     ), merged AS (
       SELECT area_id, sp_code, norm_name,
              mode() WITHIN GROUP (ORDER BY name) AS name,
              (array_agg(highway ORDER BY array_position($2::text[], highway)))[1] AS highway,
              array_agg(DISTINCT osm_id ORDER BY osm_id) AS osm_ids,
              ST_Multi(ST_LineMerge(ST_UnaryUnion(ST_CollectionExtract(ST_Collect(geom), 2)))) AS geom
       FROM pieces
       WHERE NOT ST_IsEmpty(geom)
       GROUP BY area_id, sp_code, norm_name
     )
     INSERT INTO streets (street_id, name, norm_name, highway, sp_area_id, osm_ids, length_m, country, generation, geom)
     SELECT md5('fascia-st:' || sp_code || ':' || norm_name)::uuid, name, norm_name, highway, area_id, osm_ids,
            ST_Length(geom::geography), 'ZA', $1, geom
     FROM merged
     WHERE NOT ST_IsEmpty(geom)`,
    [generation, HIGHWAYS],
  );
  const roadStats = ROAD_STATS
    ? await client.query(
        `INSERT INTO area_stats (area_id, generation, road_km, named_road_km, updated_at)
         SELECT area_id, $1,
                sum(m) / 1000.0,
                sum(m) FILTER (WHERE norm_name IS NOT NULL) / 1000.0,
                now()
         FROM (SELECT area_id, norm_name, ST_Length(geom::geography) AS m FROM clipped) t
         GROUP BY area_id
         ON CONFLICT (area_id, generation) DO UPDATE
           SET road_km = EXCLUDED.road_km, named_road_km = EXCLUDED.named_road_km, updated_at = now()`,
        [generation],
      )
    : { rowCount: 0 };

  const pruned = await client.query(
    `DELETE FROM streets a
     WHERE a.generation = $1 AND a.length_m < $2
       AND EXISTS (
         SELECT 1 FROM streets b
         WHERE b.generation = a.generation AND b.norm_name = a.norm_name AND b.street_id <> a.street_id
           AND b.osm_ids && a.osm_ids AND b.length_m >= $2)`,
    [generation, MIN_PIECE_M],
  );
  await client.query("COMMIT");

  // Ways outside every SP: Lesotho (in the Geofabrik extract) and any census gaps.
  const outside = await client.query(
    `SELECT count(*)::int AS n FROM streets_src r
     WHERE NOT EXISTS (SELECT 1 FROM sp_parts p WHERE ST_Intersects(r.geom, p.geom))`,
  );

  const stats = await client.query(
    `SELECT count(*)::int AS streets, count(DISTINCT sp_area_id)::int AS subplaces,
            round(sum(length_m) / 1000)::int AS km
     FROM streets WHERE generation = $1`,
    [generation],
  );
  const counts = {
    ways_read: ways.read,
    ways_kept: ways.kept,
    road_stats_cells: roadStats.rowCount,
    ways_outside_sp: outside.rows[0].n,
    pieces_inserted: inserted.rowCount,
    stubs_pruned: pruned.rowCount,
    ...stats.rows[0],
  };

  // The extract's replication timestamp is the vintage, and it was recorded only as a loose
  // provenance key below -- so /v1/places/layers, the one endpoint that publishes vintages,
  // showed the ST row with no vintage and no `current` while the pack held the date all along.
  // Same defect as the LOC tier's, found the same day and fixed the same way: that endpoint
  // reads `sources[<layer>].vintages[<adm>]`, so the fact has to be written in that shape too.
  //
  // A pack built from an extract whose header carries no timestamp gets no vintage rather than
  // an invented one. Where a pin exists it was cross-checked against this read immediately after
  // the download -- see assertExtractMatchesPin, called from main() before any osmium run.
  await recordSource(client, country, generation, "lines_streets", {
    ...(streetVintage
      ? {
        vintages: {
          ST: {
            vintage: streetVintage,
            vintage_source: `read: osmosis_replication_timestamp in the header of ${path.basename(new URL(PBF_URL).pathname)}`,
            superseded_by: curatedSt ? curatedSt.superseded_by || null : null,
            superseded_from: curatedSt ? curatedSt.superseded_from || null : null,
            supersession_note: curatedSt ? curatedSt.note || null : null,
          },
        },
      }
      : {}),
    source: PBF_URL,
    // From the constant, not retyped. These two said "ODbL 1.0" and "© OpenStreetMap
    // contributors" as literals while attribution.js spelt the licence
    // "Open Database License (ODbL) 1.0" -- loose provenance rather than a served credit, so
    // nothing broke, and still a copy that contradicted the credit beside it. A pack already in
    // production keeps the old literal until streets are next ingested.
    license: OSM_ODBL.license,
    // A SERVED CREDIT, NOT A NOTE ABOUT ONE -- `attribution_required` beside it, and the whole
    // object rather than its `text`. Until 1 December 2026 this layer recorded the sentence as
    // free text with no `attribution_required`, and packFacts() emits a credit only where both
    // keys are present AND the credit is an object. So no pack has ever recorded who supplied
    // its streets: measured across all four generations that hold the layer, two carried the
    // bare string and two carried nothing at all.
    //
    // ODbL 1.0 clause 4.3 requires the acknowledgement, so this was never optional. It reached
    // hosts anyway because server.js carried a hardcoded OpenStreetMap constant for the streets
    // layer -- the identical arrangement that credited Google Open Buildings for Singapore's
    // OpenStreetMap footprints on 30 November 2026, a false credit produced by an API guessing
    // at a source. The constant stays as a fallback for packs already loaded; from here the
    // pack says who supplied it.
    attribution_required: true,
    attribution: OSM_ODBL,
    pbf_sha256: await sha256(pbf),
    pbf_bytes: fs.statSync(pbf).size,
    osm_replication_timestamp: replication,
    highways: HIGHWAYS,
    min_piece_m: MIN_PIECE_M,
    counts,
  });
  fs.rmSync(seqPath, { force: true });
  fs.rmSync(highwaysPbf, { force: true });

  console.log(JSON.stringify({ ok: true, generation, ...counts }));
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
