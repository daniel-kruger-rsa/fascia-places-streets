// What a pack can and cannot answer in a country, measured and stored as data.
//
// A host asked the coverage question twice on purpose — can a building be identified at
// all, separately from whether it carries an entrance ref, a floor count or a house number —
// because conflating them builds a feature that works in one country and is absent in
// another. This ingest answers both for one country and writes them to `coverage`, so a host
// sizes its picker from the API instead of shipping a country list in its own code.
//
// Nothing about an individual building is stored here: the OSM extract is counted, not kept.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { connect } = require("./db");
const { assertCountryMatchesGeneration } = require("./country-guard");
const { recordSource } = require("./pack-meta");
const { floorKind } = require("./cell-tier");

const generation = process.env.PACK_GENERATION || "mdb-zaf-2020";
// THE VARIABLE THIS READ COULD NOT REACH IT. `COVERAGE_COUNTRY` appeared in exactly one place in
// the repository -- the line below -- and in no compose passthrough, so a shell setting it was
// dropped at the container boundary and this ingest fell back to its hardcoded `ZA`. It was
// unreachable configuration: this ingest could never have been run for any country but South
// Africa, and the `coverage` layer a host reads to size a feature existed for one country
// because no other country could be asked for.
// Compose passes `PACK_COUNTRY`, which every other ingest reads, so that is what this reads now.
// The old name still works for a direct `node` invocation, which is how a workstation runs this,
// and is kept for that rather than for symmetry.
const country = (process.env.PACK_COUNTRY || process.env.COVERAGE_COUNTRY || "ZA").toUpperCase();
const cacheDir = process.env.PACK_CACHE || "/packs/cache";
const PBF_URL = process.env.STREETS_PBF_URL || "https://download.geofabrik.de/africa/south-africa-latest.osm.pbf";

function osmium(args) {
  return execFileSync("osmium", args, { maxBuffer: 1 << 26 }).toString().trim();
}

// osmium counts what a filter kept; the intermediate files are deleted as we go.
function countFiltered(src, filters, kinds) {
  const out = path.join(cacheDir, `cov-${Math.random().toString(36).slice(2, 8)}.osm.pbf`);
  osmium(["tags-filter", src, ...filters, "-O", "-o", out]);
  const counts = {};
  for (const kind of kinds) counts[kind] = Number(osmium(["fileinfo", "-e", "-g", `data.count.${kind}`, out]));
  return { file: out, counts };
}

function total(counts) {
  return Object.values(counts).reduce((a, b) => a + b, 0);
}

async function put(client, measure, value, detail) {
  await client.query(
    `INSERT INTO coverage (country, generation, measure, value, detail, updated_at)
     VALUES ($1,$2,$3,$4,$5::jsonb, now())
     ON CONFLICT (country, generation, measure) DO UPDATE
       SET value = EXCLUDED.value, detail = EXCLUDED.detail, updated_at = now()`,
    [country, generation, measure, value, JSON.stringify(detail || {})],
  );
}

async function main() {
  const client = await connect(process.env.DATABASE_URL);
  await assertCountryMatchesGeneration(client, country, generation);
  await client.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));

  // THE FLOOR CELL KIND IS DECLARED, in cell-tier.js, and was the literal `'subplace'` here
  // until 3 December 2026. These ratios are the pack's answer to "what can you tell me about a
  // cell", so the denominator has to be the pack's own floor: computed over `subplace` for a
  // Zimbabwean pack it would have divided by zero cells and reported every ratio absent -- the
  // layer reporting itself unmeasured while the data sat there, which is the exact shape of the
  // Singapore streets fault of 30 November 2026.
  const floor = floorKind(country, generation);

  // 1. Identity: what the pack already knows about structures per cell.
  const { rows: bld } = await client.query(
    `SELECT count(*)::int AS cells,
            count(*) FILTER (WHERE buildings > 0)::int AS with_any,
            coalesce(sum(buildings), 0)::bigint AS structures,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY crowding_10m) AS crowd_p50,
            percentile_cont(0.9) WITHIN GROUP (ORDER BY crowding_10m) AS crowd_p90,
            count(crowding_10m)::int AS crowd_cells
     FROM area_stats st
     JOIN areas a ON a.area_id = st.area_id AND a.generation = st.generation
     WHERE st.generation = $1 AND a.kind = $3 AND a.country = $2`,
    [generation, country, floor],
  );
  const b = bld[0];
  if (b.cells) {
    await put(client, "buildings_any", b.with_any / b.cells, {
      cells: b.cells,
      cells_with_any: b.with_any,
      structures: Number(b.structures),
      source: "google_open_buildings",
    });
    if (b.crowd_cells) {
      await put(client, "crowding_10m", Number(b.crowd_p50), {
        p50: Number(b.crowd_p50),
        p90: Number(b.crowd_p90),
        measured_cells: b.crowd_cells,
        note: "mean other structures within 10 m; sizes a building picker, per cell on /area/{id}",
      });
    }
  }

  // 2. Attributes: counted from the OSM extract, never stored.
  const pbf = path.join(cacheDir, path.basename(new URL(PBF_URL).pathname));
  if (!fs.existsSync(pbf)) {
    console.warn("no OSM extract cached at", pbf, "— attribute coverage skipped (run the streets ingest first)");
  } else {
    console.log("counting OSM buildings");
    const buildings = countFiltered(pbf, ["w/building", "r/building"], ["ways", "relations"]);
    const nBuildings = total(buildings.counts);
    const withNumber = countFiltered(buildings.file, ["w/addr:housenumber", "r/addr:housenumber"], ["ways", "relations"]);
    const withLevels = countFiltered(buildings.file, ["w/building:levels", "r/building:levels"], ["ways", "relations"]);
    console.log("counting OSM entrances");
    const entrances = countFiltered(pbf, ["n/entrance"], ["nodes"]);
    const withRef = countFiltered(entrances.file, ["n/ref"], ["nodes"]);
    const nEntrances = total(entrances.counts);

    await put(client, "osm_housenumber", nBuildings ? total(withNumber.counts) / nBuildings : null, {
      buildings: nBuildings,
      with: total(withNumber.counts),
    });
    await put(client, "osm_levels", nBuildings ? total(withLevels.counts) / nBuildings : null, {
      buildings: nBuildings,
      with: total(withLevels.counts),
    });
    await put(client, "osm_entrance_ref", nEntrances ? total(withRef.counts) / nEntrances : null, {
      entrances: nEntrances,
      with_ref: total(withRef.counts),
      note: "an entrance picker is only worth building where this is high",
    });
    for (const f of [buildings.file, withNumber.file, withLevels.file, entrances.file, withRef.file]) {
      fs.rmSync(f, { force: true });
    }
  }

  const { rows } = await client.query(
    "SELECT measure, round(value::numeric, 4) AS value FROM coverage WHERE country = $1 AND generation = $2 ORDER BY measure",
    [country, generation],
  );
  await recordSource(client, country, generation, "coverage", {
    country,
    source: "pack measures plus counts from the OSM extract (counted, not stored)",
    measures: rows.map((r) => `${r.measure}=${r.value}`),
  });
  console.log(JSON.stringify({ ok: true, generation, country, measures: rows }));
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
