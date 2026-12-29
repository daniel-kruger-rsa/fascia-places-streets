// Building counts per cell, from OpenStreetMap footprints (ODbL 1.0).
//
//   BUILDINGS_PBF_URL=https://download.geofabrik.de/asia/malaysia-singapore-brunei-latest.osm.pbf \
//   PACK_GENERATION=sg-mp-2019 PACK_COUNTRY=SG node ingest-buildings-osm.js
//
// WHY A SECOND BUILDINGS INGEST RATHER THAN A FLAG ON THE FIRST. ingest-buildings.js reads Google
// Open Buildings, which publishes machine-detected centroids with a confidence score, in S2-tiled
// CSVs, for Africa, South Asia, South-East Asia and Latin America. This reads hand-mapped polygons
// out of an OpenStreetMap extract. The sources share nothing but the word building: different
// geometry, different licence, different failure modes, and a different reason to trust them. One
// file with a mode switch would be two ingests wearing one name.
//
// WHY OPENSTREETMAP FOR SINGAPORE. Google Open Buildings does not publish a country list we could
// read -- that page is a client-rendered application -- and even if Singapore is inside its
// South-East Asia region, the extract this pack ALREADY downloads for streets and localities holds
// the same features first-hand. A 2020 National University of Singapore study found 97.67% of HDB
// blocks present in OpenStreetMap. Taking them from the file we already have shares one vintage and
// one replication timestamp with the other two OSM layers and adds no supplier.
//
// WHAT THIS COUNT MEANS, AND IT IS NOT WHAT IT MEANS IN SOUTH AFRICA. A building in Singapore is
// not a home. Measured from HDB Property Information on 30 November 2026: 10,817 residential blocks
// hold 1,179,156 dwelling units, a mean of 109 per block and up to 584 in one. So a footprint count
// here counts towers, and reading it as a household count is wrong by two orders of magnitude. The
// count is still true and still worth having -- it is what /point uses to offer a member the
// structures a coordinate cannot tell apart -- but the pack says what it counts, in pack_meta,
// rather than leaving a host to assume South Africa's meaning. See docs/DESIGN-sg-pack.md.
//
// CROWDING IS DELIBERATELY NOT COMPUTED. ingest-buildings.js derives crowding_10m, a mean over
// structures of how many structures sit within ten metres, and building_candidates from it. In a
// high-rise city that measures the spacing of towers and not the crowding of people, so this ingest
// leaves both unmeasured. A null reads as "not measured", which is true; a number would read as a
// measurement of something it is not.
const fs = require("fs");
const crypto = require("crypto");
const path = require("path");
const { execFileSync } = require("child_process");
const readline = require("readline");
const { connect } = require("./db");
const { assertCountryMatchesGeneration } = require("./country-guard");
const { recordSource } = require("./pack-meta");
const { OSM_ODBL } = require("./attribution");
const { floorKind } = require("./cell-tier");

const generation = process.env.PACK_GENERATION;
const country = (process.env.PACK_COUNTRY || "SG").toUpperCase();
const cacheDir = process.env.PACK_CACHE || "/packs/cache";
const PBF_URL = process.env.BUILDINGS_PBF_URL;

// `building=*` EXCEPT THE TAGS THAT ARE NOT A BUILDING. `building=no` is an explicit negation and
// `building=roof` is a canopy with no enclosure -- a bus shelter or a fuel station forecourt.
// Everything else that carries the key is a structure somebody mapped on the ground.
const NOT_A_BUILDING = new Set(["no", "roof", "canopy"]);

function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1_000_000) {
    console.log("cached", path.basename(dest));
    return;
  }
  console.log("download", url);
  execFileSync("curl", ["-fL", "--retry", "3", "-o", dest, url], { stdio: "inherit" });
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function replicationTimestamp(pbf) {
  try {
    const out = execFileSync("osmium", ["fileinfo", "-g", "header.option.osmosis_replication_timestamp", pbf]);
    return String(out).trim() || null;
  } catch {
    return null;
  }
}

// Streams the osmium GeoJSONSeq export into a staging table as POINTS. The polygon is read and
// then discarded on purpose: this pack stores a count per cell and a centroid, never a footprint,
// which is the same restraint ingest-buildings.js applies to Google's data and for the same
// reason -- a footprint is the source's to publish, not ours.
async function loadCentroids(client, seqPath) {
  const rl = readline.createInterface({ input: fs.createReadStream(seqPath), crlfDelay: Infinity });
  let read = 0;
  let skippedTag = 0;
  let batch = [];
  const flush = async () => {
    if (!batch.length) return;
    const values = batch.map((_, i) => `($${i * 2 + 1}, ST_SetSRID(ST_GeomFromGeoJSON($${i * 2 + 2}),4326))`).join(",");
    await client.query(
      `INSERT INTO buildings_src (osm_id, geom) VALUES ${values}`,
      batch.flatMap((b) => [b.id, b.geom]),
    );
    batch = [];
  };
  for await (const raw of rl) {
    // STRIP THE RECORD SEPARATOR. A GeoJSON text sequence prefixes every record with 0x1E
    // (RFC 8142), and osmium emits them, so `JSON.parse` on the raw line throws on every single
    // feature. ingest-streets.js has done this since it was written; this ingest did not, and the
    // first run reported `{"read":0,"skipped":0}` against a 489 MB export that was perfectly good.
    //
    // AND THE PARSE IS NO LONGER WRAPPED, which is the actual lesson. A `try { } catch { continue }`
    // around it turned "every line is unparseable" into "the country has no buildings" -- counted
    // as neither read nor skipped, so both counters agreed the file was empty. The zero-row guard
    // below caught it, but only because it exists; the diagnosis cost far more than the bug. A
    // malformed line should stop the run and say which line, the way the streets ingest does.
    const line = raw.replace(/^\x1e/, "").trim();
    if (!line) continue;
    const f = JSON.parse(line);
    const props = f.properties || {};
    const tag = String(props.building || "").toLowerCase();
    if (NOT_A_BUILDING.has(tag)) {
      skippedTag += 1;
      continue;
    }
    if (!f.geometry) continue;
    read += 1;
    batch.push({ id: String(props.type_id || props.id || read), geom: JSON.stringify(f.geometry) });
    if (batch.length >= 2000) {
      await flush();
      if (read % 100000 === 0) console.log("buildings", read);
    }
  }
  await flush();
  return { read, skipped_not_a_building: skippedTag };
}

async function main() {
  if (!generation) throw new Error("set PACK_GENERATION");
  if (!PBF_URL) {
    throw new Error(
      "set BUILDINGS_PBF_URL to the same extract the streets and locality layers used, so all "
      + "three OpenStreetMap layers of a pack share one vintage",
    );
  }

  fs.mkdirSync(cacheDir, { recursive: true });
  const pbf = path.join(cacheDir, path.basename(new URL(PBF_URL).pathname));
  download(PBF_URL, pbf);
  const digest = sha256(pbf);
  const replication = replicationTimestamp(pbf);

  const buildingsPbf = path.join(cacheDir, "buildings-osm.osm.pbf");
  const seqPath = path.join(cacheDir, "buildings-osm.geojsonseq");
  const configPath = path.join(cacheDir, "buildings-osm-export.json");
  fs.writeFileSync(configPath, JSON.stringify({ attributes: { type: false, id: false }, include_tags: ["building"] }));

  console.log("osmium tags-filter");
  execFileSync("osmium", ["tags-filter", pbf, "wa/building", "-O", "-o", buildingsPbf], { stdio: "inherit" });
  console.log("osmium export");
  execFileSync(
    "osmium",
    ["export", buildingsPbf, "-c", configPath, "--geometry-types=polygon", "--add-unique-id=type_id",
      "-f", "geojsonseq", "-O", "-o", seqPath],
    { stdio: "inherit" },
  );

  const client = await connect(process.env.DATABASE_URL);
  await assertCountryMatchesGeneration(client, country, generation);
  try {
    await client.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
    await client.query("BEGIN");

    await client.query("CREATE TEMP TABLE buildings_src (osm_id text, geom geometry(Geometry, 4326))");
    const counts = await loadCentroids(client, seqPath);
    console.log("buildings", JSON.stringify(counts));
    if (!counts.read) {
      throw new Error(
        `no building footprints in ${path.basename(pbf)}. Every populated extract has them, so `
        + "this means the filter or the export config is wrong rather than the country being "
        + "empty. Nothing was written.",
      );
    }

    // CENTROIDS, computed here and stored instead of the polygon. ST_PointOnSurface rather than
    // ST_Centroid: a centroid can fall outside a concave or ring-shaped footprint, which would put
    // a courtyard building in the wrong cell at a boundary. PointOnSurface is always inside.
    await client.query("ALTER TABLE buildings_src ADD COLUMN pt geometry(Point, 4326)");
    await client.query("UPDATE buildings_src SET pt = ST_PointOnSurface(geom)");
    await client.query("CREATE INDEX ON buildings_src USING GIST (pt)");
    await client.query("ANALYZE buildings_src");

    // Subdivided cells, for the same reason the streets ingest subdivides: a point-in-polygon
    // against a few hundred large polygons is slow, and against their pieces is not.
    //
    // THE FLOOR CELL KIND IS DECLARED, in cell-tier.js, and was the literal `'subplace'` twice in
    // this file until 3 December 2026. A building count is attributed to a cell, so the kind has
    // to be the pack's own floor: run against `subplace` on a Zimbabwean pack this would have
    // matched no cell, inserted every building with a null area_id, and then reported zero
    // buildings per cell -- a measured zero, which is the one value a host is told to trust.
    const floor = floorKind(country, generation);
    await client.query(
      `CREATE TEMP TABLE sp_parts AS
       SELECT area_id, ST_Subdivide(geom, 255) AS geom
         FROM areas WHERE generation = $1 AND country = $2 AND kind = $3 AND geom IS NOT NULL`,
      [generation, country, floor],
    );
    await client.query("CREATE INDEX ON sp_parts USING GIST (geom)");
    await client.query("ANALYZE sp_parts");

    await client.query("DELETE FROM buildings WHERE generation = $1 AND country = $2", [generation, country]);
    // THE SAME COLUMNS AND THE SAME ID SHAPE AS THE GOOGLE INGEST, so two sources can sit in one
    // partitioned table and a host cannot tell which cell came from which by the shape of its row.
    // `source` is 'osm' -- a value the schema's own comment already anticipated -- and `source_ref`
    // is the OSM type_id, which is the only key either side can re-fetch a footprint by.
    //
    // area_m2 IS MEASURED HERE AND THE FOOTPRINT IS NOT KEPT. It is the one fact about the polygon
    // worth carrying: a 584-dwelling block and a bus shelter are both one structure, and the area
    // is what distinguishes them without republishing a boundary that is OpenStreetMap's to serve.
    const inserted = await client.query(
      `INSERT INTO buildings (building_id, generation, country, source, source_ref, area_id, area_m2, centroid)
       SELECT md5('fascia-bld:osm:' || b.osm_id)::uuid,
              $1, $2, 'osm', b.osm_id, p.area_id, ST_Area(b.geom::geography), b.pt
         FROM buildings_src b JOIN sp_parts p ON ST_Contains(p.geom, b.pt)
       ON CONFLICT DO NOTHING`,
      [generation, country],
    );

    // THE COUNT GOES WHERE EVERY OTHER MEASURE LIVES, and crowding does not. area_stats already
    // holds a row per cell from the derive step, so this updates rather than inserts: a building
    // count is one measure of a cell, not a cell of its own.
    //
    // THIS WAS TWO STATEMENTS UNTIL 29 DECEMBER 2026 AND THE SECOND ONE ZERO-FILLED ONLY
    // `WHERE s.buildings IS NULL`, WHICH IS HOW SIXTEEN STRUCTURES THAT DO NOT EXIST WERE SERVED.
    // The first statement writes a count to every cell the footprints fall in; the second was
    // meant to say what its own comment still says below -- a cell the extract covered and found
    // nothing in is a measured zero, not an absence. But a cell carrying a count from an EARLIER
    // run is not NULL, so it was matched by neither statement and kept that count. Singapore's
    // 2025 pack was built with the Google ingest by mistake, the rows were deleted and
    // `ingest-buildings-osm.js` re-run, and PULAU SELETAR and LORONG HALUS went on reporting 5 and
    // 11 structures against zero rows -- which moved the published `buildings_any` from 329/332 to
    // 331/332, 0.9910 to 0.9970, and was reported as the 2025 edition covering more of the city
    // than the 2019 one. docs/DESIGN-sg-pack.md has the account.
    //
    // ONE STATEMENT NOW, over the pack's floor cells, writing `coalesce(c.n, 0)`: a cell the
    // aggregate does not mention is written zero rather than skipped, so no earlier run's value
    // can survive a re-run. It costs no extra scan -- `c` is the aggregate the old first statement
    // already computed, lifted into a CTE so the row count can be read off it as well.
    //
    // RESTRICTING THE WRITE TO THE FLOOR KIND LOSES NOTHING, measured rather than assumed: every
    // generation in the dev stack carries `buildings` on exactly one kind, and it is that pack's
    // floor every time -- SG subzone 332, ZA subplace 22,117 and 24,660, ZW ward 1,961. Buildings
    // are assigned to `sp_parts` above, so a non-floor cell could not acquire a count anyway.
    //
    // `cells_measured` IS NOW COUNTED RATHER THAN READ OFF A rowCount, and that is the other half
    // of the fix. It used to be the first UPDATE's `rowCount` -- cells that had structures -- and
    // it was RIGHT when everything else was wrong: `pack_meta` said 329 while the coverage measure,
    // which reads `area_stats`, said 331. Two of our own records disagreed and nothing compared
    // them. It is counted here from `buildings`, the authoritative table, so it stays independent
    // of whatever `area_stats` holds instead of becoming a second copy of it.
    const { rows: [counted] } = await client.query(
      `WITH c AS (
         SELECT area_id AS cell, count(*)::int AS n
           FROM buildings
          WHERE generation = $1 AND country = $2 AND area_id IS NOT NULL
          GROUP BY 1
       ), w AS (
         UPDATE area_stats s
            SET buildings = coalesce(c.n, 0)
           FROM areas a LEFT JOIN c ON c.cell = a.area_id
          WHERE s.area_id = a.area_id
            AND s.generation = $1
            AND a.generation = $1
            AND a.country = $2
            AND a.kind = $3
            AND s.buildings IS DISTINCT FROM coalesce(c.n, 0)
         RETURNING 1
       )
       SELECT (SELECT count(*) FROM c)::int AS cells_with_any,
              (SELECT count(*) FROM w)::int AS cells_written`,
      [generation, country, floor],
    );

    await recordSource(client, country, generation, "counts_buildings", {
      source: "OpenStreetMap contributors",
      extract: PBF_URL,
      sha256: digest,
      osm_replication_timestamp: replication,
      license: "ODbL 1.0",
      method: "https://github.com/daniel-kruger-rsa/fascia-places-streets",
      footprints_read: counts.read,
      skipped_not_a_building: counts.skipped_not_a_building,
      centroids_inside_a_cell: inserted.rowCount,
      cells_measured: counted.cells_with_any,
      geometry_stored: "centroid only (ST_PointOnSurface); no footprint, no address, no tag",
      // WHAT THE NUMBER COUNTS, said in the pack rather than left to a host's assumption. The ZA
      // reading -- one structure is roughly one dwelling -- does not hold here.
      counts: "building structures, not dwellings",
      counts_note:
        "A building in Singapore is not a home. HDB Property Information records 1,179,156 "
        + "dwelling units across 10,817 residential blocks, a mean of 109 per block and up to 584 "
        + "in one, so this figure counts towers and is not a proxy for households. A dwellings "
        + "measure is designed and not built: HDB publishes per block and address, and its 27 town "
        + "codes do not map onto the 55 Master Plan planning areas, so placing those counts in "
        + "cells needs geocoding rather than a crosswalk of our invention.",
      crowding_measured: false,
      crowding_note:
        "crowding_10m and building_candidates are deliberately not computed for this pack. They "
        + "are a mean over structures of how many structures sit within ten metres; in a high-rise "
        + "city that measures the spacing of towers and not the crowding of people. They stay null, "
        + "which reads as not measured, because that is what is true.",
      attribution_required: true,
      attribution: OSM_ODBL,
    });

    await client.query("COMMIT");

    console.log(`buildings for ${generation} (${country})`);
    console.log(`  footprints read          ${counts.read}`);
    console.log(`  skipped (building=no/roof) ${counts.skipped_not_a_building}`);
    console.log(`  centroids inside a cell  ${inserted.rowCount}`);
    console.log(`  cells measured           ${counted.cells_with_any}`);
    console.log(`  cells written            ${counted.cells_written}`);
    console.log("  crowding_10m             not computed, by design");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(String((e && e.message) || e));
  process.exit(1);
});
