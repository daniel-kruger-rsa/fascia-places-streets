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
// Floor cells merged per statement. 1,000 of the United States' 84,415 tracts is 85 statements;
// the whole-country statement it replaces needed more memory than the machine had.
//
// SMALL, AND OVERRIDABLE WITHOUT EDITING THIS FILE, because the right size cannot be reasoned out
// from here. Cells are the only safe cut -- a street never merges across one -- but they are not
// an even one: a batch of dense urban tracts carries far more clipped pieces than a batch of rural
// ones, so the heaviest batch, not the average, is what has to fit. Lower it and the per-statement
// overhead grows, which is noise against the union work inside it. This file is an ODbL method
// file, so every change to it owes a method republish; a number an operator can turn without one
// is worth more here than a number that is exactly right today.
const CELL_BATCH = Number(process.env.STREETS_CELL_BATCH || 1000);

// ONE OSMIUM STEP, RESUMABLE, AND WITH ITS NODE INDEX ON DISK RATHER THAN IN RAM.
//
// WHY THE INDEX MOVED, MEASURED ON 21 December 2026 ON THE UNITED STATES EXTRACT. `osmium export`
// needs the location of every node a way references, and its default index, `flex_mem`, keeps them
// in memory. The filtered United States highways file holds 350,725,846 nodes; the export reached
// 6.6 GiB resident on a 7.8 GB machine and the kernel OOM killer chose it -- `anon-rss:6943400kB`
// in the log. Nothing was written and no row changed, so the failure was clean, but it was also
// invisible until someone read a log: the process is killed by a signal, so there is no exception
// and no message of osmium's own to find.
//
// `sparse_file_array` puts the same index in a file: 12 bytes per stored node, which came to
// 5.23 GiB on disk, and the export then completed in 2 h 39 min with the container's memory flat.
// It is `sparse` rather than `dense` because dense allocates 8 bytes per node id up to the highest
// id in the file, and OSM node ids now run past 12 billion -- about 100 GB for a file holding
// 350 million of them. Sparse requires the nodes to be sorted by id, which every Geofabrik extract
// is.
//
// WHY THE STEPS SKIP THEMSELVES, AND WHY EXISTENCE ALONE WOULD NOT BE SAFE ENOUGH TO LET THEM.
// These two steps cost 19 minutes and 2 h 39 min on the United States, and until now both re-ran
// unconditionally -- so a failure in the hours AFTER them, of which this pipeline has many, paid
// for them again. The reason a plain `fs.existsSync` guard would have been wrong is on the record:
// the OOM above left `streets.geojsonseq` present and ZERO BYTES, and a guard reading existence
// would have skipped the export and loaded nothing. So each step writes `<name>.part` and renames
// only after osmium exits 0. A rename within one filesystem is atomic, which makes the final name
// mean "a completed run produced this" rather than "a run touched this".
//
// THE FORMAT IS PASSED EXPLICITLY because of that temporary name: osmium reads the output format
// from the file suffix, and `.part` is not a suffix it knows.
function osmiumStep(label, outPath, args, format) {
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    console.log("cached", path.basename(outPath));
    return;
  }
  const part = `${outPath}.part`;
  console.log(label);
  execFileSync("osmium", [...args, "-f", format, "-O", "-o", part], { stdio: "inherit" });
  fs.renameSync(part, outPath);
}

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
  const nodeIndex = path.join(cacheDir, "nodes.idx");
  osmiumStep("osmium tags-filter", highwaysPbf, ["tags-filter", pbf, `w/highway=${HIGHWAYS.join(",")}`], "pbf");
  osmiumStep(
    "osmium export",
    seqPath,
    [
      "export", highwaysPbf, "-c", configPath,
      "--geometry-types=linestring", "--add-unique-id=type_id",
      "-i", `sparse_file_array,${nodeIndex}`,
    ],
    "geojsonseq",
  );
  // The index is scratch and is the size of a pack: 5.23 GiB for the United States. The export
  // that needed it has completed by here, and a re-run that skips the export does not want it
  // either, so it goes rather than sitting on the disk the clip is about to need.
  if (fs.existsSync(nodeIndex)) fs.rmSync(nodeIndex, { force: true });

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

  // MERGED A BATCH OF CELLS AT A TIME, NOT ALL OF THEM IN ONE STATEMENT. Rewritten 22 December
  // 2026, after the single statement stalled a 16 GB workstation for nearly five hours on the
  // United States.
  //
  // WHAT THE ONE STATEMENT DID. `ST_Collect` accumulates every clipped piece of one street in one
  // cell into a single geometry, and `ST_UnaryUnion` then works on that. The accumulator is an
  // aggregate TRANSITION VALUE, so it lives in memory for every group being built at once --
  // Postgres can spill a hash aggregate's tuples but not a growing geometry. South Africa has
  // 222,552 streets across 23,222 sub-places and fitted; the United States clipped 40,612,264
  // ways across 84,415 tracts, and the machine reached its Windows commit limit (51.07 GB of
  // 51.94) with the virtual machine unable to schedule `echo`. Four hours and forty-three minutes
  // in, the statement had produced nothing: it was not computing, it was thrashing.
  //
  // THE BATCH IS CELLS, because `area_id` is the leading column of the GROUP BY and a street
  // never merges across cells -- that is what `sp_code` in the street_id means. So cutting on
  // cells partitions the work without changing a single output row, which a batch on names or on
  // pieces would not: both would split a group and emit two half-merged streets.
  //
  // THE INDEX IS NOT OPTIONAL. Without it each batch sequentially scans all 40 million clipped
  // rows, and forty-two batches of that is far worse than the statement this replaces.
  console.log("merge");
  await client.query("CREATE INDEX ON clipped (area_id)");
  await client.query("ANALYZE clipped");
  await client.query("BEGIN");
  await client.query("DELETE FROM streets WHERE generation = $1", [generation]);
  const cells = (await client.query(
    `SELECT DISTINCT area_id FROM clipped WHERE norm_name IS NOT NULL ORDER BY area_id`,
  )).rows.map((r) => r.area_id);
  let inserted = 0;
  for (let i = 0; i < cells.length; i += CELL_BATCH) {
    const slice = cells.slice(i, i + CELL_BATCH);
    const res = await client.query(
      `WITH pieces AS (
         SELECT area_id, sp_code, osm_id, name, norm_name, highway, geom
         FROM clipped WHERE norm_name IS NOT NULL AND area_id = ANY($4::uuid[])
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
              ST_Length(geom::geography), $3, $1, geom
       FROM merged
       WHERE NOT ST_IsEmpty(geom)`,
      [generation, HIGHWAYS, country, slice],
    );
    inserted += res.rowCount;
    // SAYS SOMETHING EVERY BATCH, which the statement it replaces could not. A step that prints
    // one word and then nothing for five hours is indistinguishable from a wedged one, and that
    // is exactly the call that had to be made about it with no evidence either way.
    console.log("merge", `${Math.min(i + CELL_BATCH, cells.length)}/${cells.length} cells`, inserted, "streets");
  }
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

  // THE PRUNE PLANS AGAINST THIS TABLE, and until this line it planned against statistics
  // describing the table as it was BEFORE the merge above inserted its rows. Every staging
  // table here is analysed for exactly this reason (streets_src, sp_parts, clipped); streets
  // itself was the one that was not, and it is the only one the planner reads mid-transaction
  // with millions of rows it cannot yet see. Measured on ZA 2026-12-23: stale statistics cost
  // 1,769,734 and plan a per-row index probe believing it returns one row; fresh statistics
  // cost 243,549. South Africa absorbs that because its name groups average 1.9 rows and peak
  // at 408, so a wrong estimate stays cheap. The United States is where it bites: one
  // norm_name such as "main street" spans the whole country, so the probe the planner costs
  // at one row returns thousands, and the prune ran four hours without finishing.
  // A GIN index on osm_ids was tried first and is NOT the fix: with fresh statistics the
  // planner never chose it, and the plan cost was the same to within 8% whether it existed
  // or not. The overlap stays a filter; the estimate was the whole problem.
  await client.query("ANALYZE streets");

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
    pieces_inserted: inserted,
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
