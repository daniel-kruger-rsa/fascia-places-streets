// WHICH KIND IS A PACK'S FLOOR -- the finest official cell, the one streets are identified
// within, buildings are counted into and coverage is measured over.
//
// WHY THIS FILE EXISTS. Until 3 December 2026 the answer was the string `'subplace'`, written as
// a literal in 17 files, four of them published ODbL method files. That worked for exactly as
// long as every pack's floor happened to be a South African sub-place, and it had already
// stopped being true twice:
//
//   Singapore  loaded its Master Plan Subzones AS `subplace` -- 332 of them -- because that is
//              what the code demanded. A Master Plan Subzone is not a sub-place; the pack said
//              it was, so that ingest-streets.js would run. FIXED 24 DECEMBER 2026: the floor is
//              `subzone`, and Singapore's other two tiers moved with it. What this file said
//              stood in the way -- that retiring the fudge changes every Singapore area_id --
//              was wrong, and the SG entry below carries the measurement.
//   Zimbabwe   has no sub-place tier at all. Its finest cell is a ward, and that is not a
//              preference: geoBoundaries 404s ZWE ADM4 and ADM5 in all three releases, the
//              authoritative OCHA COD states its own structure as three levels, and HDX
//              publishes no enumeration-area dataset for the country. The ward IS the floor.
//
// THE DEFECT IS ONE WORD DOING TWO JOBS. `subplace` is simultaneously a South African
// custodian's tier name and this repository's name for a ROLE. Conflating the two forces every
// new country to either lie about its tiers or edit the published method.
//
// WHAT THE STANDARDS DO, read on 3 December 2026 and written up in docs/DESIGN-zw-pack.md:
//
//   · ADM depth is not a semantic. ADM3 is a ward in Zimbabwe and a municipality in South
//     Africa. OCHA's COD-AB carries P-codes and the full hierarchy at every level and makes no
//     claim that level n means the same thing anywhere else; geoBoundaries publishes
//     `boundaryCanonical` ("Province", "District", "Ward") beside each layer for this reason.
//   · A floor is chosen by MEASURED SIZE, not by tier name. Eurostat's NUTS sets population
//     bands per level with LAU as the municipal floor; UK census Output Areas merge below 100
//     persons and split above 625. The level a floor lands on differs by country by design.
//
// So the custodian's word stays in `kind`, and the role is declared here.
//
// DECLARED, NOT DERIVED, and that is the whole reason this is a table rather than a query. Every
// plausible derivation is wrong on data this repository already holds:
//
//   "the kind with the most cells"     ZA's `locality` tier has 9,215 rows against subplace's
//                                      24,743 -- but India's has 34,424 against 44,262, and a
//                                      country whose OSM coverage outruns its census would
//                                      silently move its own floor between ingests.
//   "the kind with no children"        `locality` has no children and is not official: it is
//                                      named by OpenStreetMap, by no government. A floor that
//                                      can drift to an unofficial tier is worse than a literal.
//   "the finest ADM level held"        Singapore's three tiers were loaded as province/mainplace/
//                                      subplace until 24 December 2026, so this returned the
//                                      fudge rather than exposing it. The derivation is still
//                                      wrong for the next pack that borrows a word, and the
//                                      point of the objection is that nothing would say so.
//
// A floor is a judgement about what a pack is FOR. It gets written down.
"use strict";

// Keyed by country, overridable per generation below. The value is a `kind` as it appears in
// `areas.kind` and in the API's KIND_ADM vocabulary.
const FLOOR_BY_COUNTRY = {
  // South Africa's census sub-place, which is where this whole vocabulary came from. 24,743 of
  // them in stats-sa-2022.
  ZA: "subplace",
  // India: Survey of India's Administrative Boundary Database village/town polygons. THIS IS THE
  // LINE THAT CHANGED, 24 December 2026, and the entry said so in advance: it read `subplace` and
  // ended "it is here so that the day it gets its own kind name this is the one line that
  // changes". That day arrived one release after Singapore's, in contract 0.54.0, and the
  // prediction held -- this is the one line, because every consumer reads the floor from here.
  //
  // It was never the fudge Singapore's was. An ABDB village IS India's finest official cell, so
  // the tier was right and only the word was wrong: a South African census term for a revenue
  // village that the Survey of India publishes as VILLAGE BOUNDARY and calls a Village. No
  // area_id moved with it either, for the same reason as Singapore -- a village seeds on
  // `fascia-in-vill:<lgd_code>`, the custodian's own code, and the seed was always named `vill`.
  IN: "village",
  // SINGAPORE: THE MASTER PLAN 2019 SUBZONE, UNDER ITS OWN NAME SINCE 24 DECEMBER 2026. This
  // entry said `subplace` and called itself an admission for three weeks, on the stated grounds
  // that "retiring it means reloading Singapore's three tiers under their own names, which
  // changes every Singapore area_id".
  //
  // THE GROUNDS WERE FALSE AND NOTHING HAD CHECKED THEM. A Singapore area_id is md5 of a seed,
  // and ingest-ura.js seeds them `fascia-sg-region:<edition>:<code>`,
  // `fascia-sg-plnarea:<edition>:<code>` and `fascia-sg-subzone:<edition>:<code>`. `kind` is in
  // none of the three. Measured against the loaded pack on 24 December 2026: md5 of
  // `fascia-sg-plnarea:2019:BM` is 964e8c66-134d-25e9-bfa3-8c4e5b445aeb, and that is the row's
  // own area_id; DT and MP matched too. So retiring the fudge was an UPDATE of one column on 392
  // rows, not a reload, and the host's ids, its stored parent chains, its streets and its
  // building counts all survived it untouched.
  //
  // THE REAL COST, which is the one that was never the objection: `subzone` is a new enum member,
  // and a generated client that validates `kind` strictly rejects an unknown value. That is a
  // re-vendor for a strict host and the reason contract 0.53.0 is a minor bump. See
  // docs/DESIGN-sg-pack.md and docs/DESIGN-kind-enum-proposals.md.
  SG: "subzone",
  // Zimbabwe: the ward, at ADM3, straight from the custodian. The first pack whose floor is not
  // called `subplace`, which is why this file exists.
  ZW: "ward",
  // UNITED STATES: the Census Bureau's census tract, and it gets its own kind name -- `tract`,
  // at `SP` -- rather than borrowing `subplace` the way India and Singapore did. Decided by
  // Daniel on 12 December 2026 and argued in docs/DESIGN-next-country-survey.md; the two things
  // worth having here beside the line itself:
  //
  //   WHY NOT THE BLOCK GROUP, which is one tier finer and was measured against this on the same
  //   day. Both tiers total 331,449,281 people, the published 2020 count for the 50 states and
  //   DC to the person, so the distributions do not choose: 84,414 tracts at a 3,761 median
  //   against 239,780 block groups at 1,260, each about as even as the other, and 7.7% of tracts
  //   are a single block group and therefore the same cell either way. What chooses is the
  //   structure. The official stack holds one floor slot, and a tract placed above the floor
  //   would have to go at `MP` -- stacking a second mainplace fudge on Singapore's.
  //
  //   WHY NOT `subplace`, WHICH IS THE WORD TWO PACKS ALREADY BORROWED. Because those two had a
  //   reason this one does not: their ids are minted and a host is reading them, so undoing the
  //   word is a migration. The United States has no pack, no ids and no host, so the word costs
  //   one line today and a migration if it is deferred.
  US: "tract",
};

// Per-generation overrides, for the case a country's two packs disagree -- a cutover where the
// new release moves the floor. Empty today, and kept rather than dropped because the lookup
// order is the point: a generation is a vintage of a pack, and a pack's floor can move between
// vintages without the country changing its mind about anything.
const FLOOR_BY_GENERATION = {
  // "ZA/stats-sa-2022": "subplace",
  //
  // THE FIRST REAL ENTRY, AND IT IS NOT A CUTOVER. `mdb-zaf-2020-gazetted` holds MDB's 2020 ward
  // delimitation and nothing else -- no main places, no sub-places, no ADM1-ADM3 -- because it
  // exists to be the geography Stats SA's 2022 ward population estimates are keyed to and the
  // from-side of a 2020-to-2026 ward crosswalk, and both of those work on ward rows alone.
  //
  // WITHOUT THIS LINE THE COUNTRY ENTRY ANSWERED, AND IT CONTRADICTED THE REST OF THE RESPONSE.
  // Measured on production 31 December 2026, the day the generation was loaded:
  //
  //   /v1/places/generation  cell_kind: "subplace"        <- the country entry, and this pack
  //                                                          holds not one sub-place
  //   /v1/places/layers      subplace held: false
  //   /v1/places/point       kind: "ward"                 <- what the finest held layer actually
  //                                                          answers
  //
  // A host reading `cell_kind` to decide what to ask for was told `subplace`, would have asked
  // for sub-places, and would have been told the level is not held -- by the same deployment, in
  // the same breath. The field exists so a host does not have to guess the floor, so naming a
  // level the pack does not hold is worse than naming none.
  //
  // This is also why the per-generation table was kept rather than dropped when it was empty: a
  // generation is a vintage of a pack and its floor can move without the country changing its
  // mind, and the lookup order already had the answer.
  "ZA/mdb-zaf-2020-gazetted": "ward",
};

// NO DEFAULT. A country missing from the table gets a refusal naming the decision, because the
// default would be `subplace` and silently assuming `subplace` is the entire defect this file
// was written to remove. The refusal costs one line in this table; the default cost Singapore
// 332 mislabelled cells and Zimbabwe a blocked layer.
function floorKind(country, generation) {
  const c = String(country || "").toUpperCase();
  const byGen = FLOOR_BY_GENERATION[`${c}/${generation}`];
  if (byGen) return byGen;
  const byCountry = FLOOR_BY_COUNTRY[c];
  if (byCountry) return byCountry;
  throw new Error(
    `no floor cell kind declared for country ${c} (generation ${generation}).\n`
      + "  Add it to FLOOR_BY_COUNTRY in cell-tier.js: the `kind` of the pack's finest OFFICIAL\n"
      + "  cell, which is the one streets are identified within and buildings are counted into.\n"
      + "  Read it off the custodian's own tiers rather than assuming `subplace`, and do not\n"
      + "  choose an OpenStreetMap-derived tier -- `locality` is named by no government.",
  );
}

// The runtime guard every consumer runs before it does any work. It replaces four copies of
// "SELECT count(*) ... kind = 'subplace'" whose error message named the wrong fix for three of
// the four countries here: `run the subplace ingest first` is not advice a Zimbabwean pack can
// act on, because there is no subplace ingest that would do anything for it.
async function assertFloorLoaded(client, country, generation) {
  const kind = floorKind(country, generation);
  const { rows } = await client.query(
    "SELECT count(*)::int AS n FROM areas WHERE generation = $1 AND country = $2 AND kind = $3",
    [generation, country, kind],
  );
  if (!rows[0].n) {
    // The kinds actually present, in the message. An operator who ran the wrong boundary ingest
    // needs to see what IS there, and a count of zero on its own sends them to look for a
    // missing file when the real answer is usually a mistyped generation.
    const { rows: held } = await client.query(
      "SELECT kind, count(*)::int AS n FROM areas WHERE generation = $1 AND country = $2 GROUP BY kind ORDER BY kind",
      [generation, country],
    );
    let diagnosis;
    if (held.length) {
      diagnosis = `  It holds: ${held.map((r) => `${r.kind}=${r.n}`).join(", ")}.\n`;
    } else {
      // NOTHING AT ALL FOR THIS COUNTRY, which is the commoner mistake and the one the message
      // used to handle worst: it said "if the kinds above look like another country's pack" with
      // no kinds above, because the query that produced them was filtered to the country that
      // has none. What an operator needs here is who DOES own this generation -- that is what
      // distinguishes a mistyped PACK_GENERATION from a boundary layer that was never loaded,
      // and those two have opposite fixes.
      const { rows: others } = await client.query(
        "SELECT country, count(*)::int AS n FROM areas WHERE generation = $1 GROUP BY country ORDER BY country",
        [generation],
      );
      diagnosis = others.length
        ? `  It holds no ${country} cells at all. Generation '${generation}' holds cells for `
          + `${others.map((r) => `${r.country}=${r.n}`).join(", ")}, so PACK_COUNTRY and\n`
          + "  PACK_GENERATION do not name the same pack -- fix the pair rather than loading into it.\n"
        : `  Generation '${generation}' is empty for every country, so no boundary layer has been\n`
          + "  loaded into it yet.\n";
    }
    throw new Error(
      `${country}/${generation} holds no '${kind}' cells, which is this pack's floor.\n`
        + diagnosis
        + "  The boundary ingest that supplies a floor is ingest-cod.js, ingest-subplace.js,\n"
        + "  ingest-ura.js or ingest-soi.js, depending on the country.",
    );
  }
  return { kind, count: rows[0].n };
}

// The parent chain for an unofficial cell, finest first, with this pack's floor at the front.
//
// WHY A FUNCTION AND NOT A CONSTANT. ingest-osm-places.js carried the chain
// ["subplace", "subdistrict", "municipality", "district", "province"] -- and `ward` is not in
// it. Zimbabwe's localities would have parented to a DISTRICT, two tiers above where they
// belong, silently, with every locality reported under the wrong cell. Putting the declared
// floor at the front fixes that for any country without anyone having to remember to extend a
// list, and it is a no-op for the three countries whose floor is already first.
// `state` IS IN THIS LIST FROM 24 December 2026, when India's ADM1 stopped being a `province`.
// It is the same defect this comment was already about, one country along: the list named every
// ADM1 word in use when it was written, India's ADM1 changed word, and nothing here would have
// said so. An Indian locality that falls outside every village, taluk and district would have
// found no parent at all rather than its State. Two words now sit at ADM1 because two countries
// use two words; `parentKinds` removes whichever is the declared floor and keeps the rest.
// `planning_area` AND `region` JOINED IT ON 24 December 2026, when Singapore's tiers took their
// own names. This is the same defect a third time and the first one caught before it shipped: the
// list named `mainplace` and `province`, Singapore stopped using both in the same commit, and a
// Singapore locality falling outside every subzone would have walked straight past its Planning
// Area and its Region to find no parent at all. 1,227 localities are loaded for the pack.
// `village` JOINED IT ON 24 December 2026 TOO, with India's own rename one release later. It is
// the floor of the only pack that holds it, so `parentKinds` strips it straight back out again for
// India and it is dead weight there -- it is in the list for the country that holds villages
// WITHOUT them being its floor, which is the case this list exists for and the case nobody
// remembered for Zimbabwe.
const COARSER_PARENTS = [
  "village", "subplace", "planning_area", "subdistrict", "municipality", "district", "province", "state", "region",
];
function parentKinds(country, generation) {
  const floor = floorKind(country, generation);
  return [floor, ...COARSER_PARENTS.filter((k) => k !== floor)];
}

module.exports = {
  floorKind,
  assertFloorLoaded,
  parentKinds,
  FLOOR_BY_COUNTRY,
  // EXPORTED FOR scripts/check-cell-tier.js, which until 31 December 2026 could not compare a
  // table it could not import. Nothing else reads it: floorKind() above is the lookup.
  FLOOR_BY_GENERATION,
};
