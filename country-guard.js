// Refuse to write a country's rows into a generation whose cells belong to another country.
//
// ITS OWN FILE, AND NOT db.js, FOR TWO REASONS. db.js is connection plumbing and this is a policy
// check -- and db.js requires `pg`, which is installed in the ingest image and not at the
// repository root, so a guard living there cannot be tested from a laptop. This module requires
// nothing: it takes a client and runs one query, so scripts/test-country-guard.js exercises every
// branch against a stub in milliseconds, with no database and no fixture.
//
// A COUNTRY IS NOT A DEFAULT, AND EVERY ONE OF THESE INGESTS TREATS IT AS ONE. Each reads its
// country from the environment and falls back to whichever country it was first written for:
// `ZA` in ingest-streets.js, ingest-geonames.js and ingest-buildings.js, `IN` in
// ingest-osm-places.js, `SG` in ingest-ura.js and ingest-buildings-osm.js. ingest-buildings.js
// does not even read the same variable -- it reads BUILDINGS_COUNTRY, so setting PACK_COUNTRY for
// a buildings run does nothing at all. A default that encodes an ingest's birthplace is right for
// the pack that came first and silently wrong for every pack after it.
//
// WHAT IT COST, on 30 November 2026. The Singapore streets build ran without PACK_COUNTRY, so
// 6,490 rows landed carrying generation `sg-mp-2019` and country `ZA`. Nothing failed. The rows
// were there, `/v1/places/streets?country=SG` returned 0 of them, and
// `/v1/places/coverage?country=SG` reported `streets: false` -- correctly, about data that was
// wrong. It was found on 2 December by reading that flag and disbelieving it, three days and one
// production transfer later.
//
// THE ANSWER WAS ALREADY IN THE DATABASE. A generation's cells know what country they are. So
// before writing country-scoped rows, ask them, and refuse if they disagree with what is about to
// be written. That is a measurement rather than a convention, and a convention is what failed.
//
// A generation whose cells do not exist yet cannot contradict anything, and that is the first
// layer of a new pack -- `ura` and `soi` are exactly that case -- so an empty answer passes. The
// variable name is passed in because the message is the only thing the operator reads, and naming
// PACK_COUNTRY to someone who needs to set BUILDINGS_COUNTRY wastes the one thing the refusal is
// for.
async function assertCountryMatchesGeneration(client, country, generation, envVar = "PACK_COUNTRY") {
  const code = String(country || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) throw new Error("country must be a two-letter code: " + country);
  const { rows } = await client.query(
    "SELECT DISTINCT country FROM areas WHERE generation = $1 AND country IS NOT NULL ORDER BY country",
    [generation],
  );
  if (!rows.length) return;
  const held = rows.map((r) => String(r.country).toUpperCase());
  if (held.length === 1 && held[0] === code) return;
  throw new Error(
    `refusing: generation "${generation}" holds cells for ${held.join(", ")}, `
    + `and this ingest is about to write rows for ${code}.\n`
    + `  Set ${envVar}=${held.length === 1 ? held[0] : "<the right country>"} and run it again.\n`
    + "  Rows written under the wrong country are not an error anyone sees: they load, they are "
    + "served to nobody, and the coverage endpoint reports the layer absent -- which is what "
    + "happened to Singapore's streets on 30 November 2026.",
  );
}

module.exports = { assertCountryMatchesGeneration };
