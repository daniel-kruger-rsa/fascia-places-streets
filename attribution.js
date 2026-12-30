// Credits a pack's sources require, in one place because more than one entry point records
// them: the full ingest writes one with the rest of a layer's provenance, and
// record-attribution.js merges one into a pack that is already loaded. Two copies of a legal
// statement is two statements.
//
// `text` is the short line that goes under a map. `statement` is the full acknowledgement in
// the rights holder's own words, for a licence or about screen. The API reads both out of
// pack_meta and serves them; see services/places-api/server.js, packFacts().

// Statistics South Africa, Census 2011 main place / sub-place — the `mdb-zaf-2020` generation.
// Still loaded and no longer the default: production's default is `stats-sa-2022`, below, and has
// been since 22 October 2026. A host reading /v1/places/generation without naming a generation gets
// the 2022 statement, so do not read this one as what a licence screen shows.
//
// Stats SA require acknowledgement and, on 20 October 2026, supplied the wording they accept.
// Two departures from the words they sent, both of which narrow what is claimed: their wording
// names the 2022 EA/placename framework, and this generation serves Census 2011 place names and
// no enumeration areas at all. Claiming the 2022 vintage or the EA framework would be claiming
// data this pack does not hold. Their reply allowed "something similar"; this exact text went
// back to them on 20 October as a confirmation and was answered on 27 October 2026 -- "Your
// wording is acceptable". See packs/SOURCES.md § Stats SA conditions of use.
const STATS_SA_CENSUS_2011 = {
  source: "Statistics South Africa",
  text: "Boundaries © Statistics South Africa, Census 2011 main place / sub-place framework",
  url: "https://www.statssa.gov.za/",
  license: "Stats SA copyright and licensing terms; not resold as a standalone product",
  statement:
    'Fascia uses the official Statistics South Africa ("Stats SA") Census 2011 placename ' +
    "geographic framework as the underlying spatial reference layer, acknowledges Stats SA " +
    "as the source and rights holder of that placename framework, and confirms that the " +
    "placename boundaries are not supplied, sold, or charged for as a standalone product " +
    "but are made available only in accordance with Stats SA's applicable copyright and " +
    "licensing terms; any fees charged by Fascia relate solely to Fascia's proprietary " +
    "data, analysis, outputs, or other value-added commercial content created by Fascia " +
    "and spatially linked to the placename boundary framework.",
};

// Statistics South Africa, Census 2022 main place / sub-place -- the generation we move to.
//
// This is the wording Stats SA sent on 20 October 2026, with ONE edit rather than the two the
// 2011 statement needs: their sentence names the 2022 framework, which is now the vintage we
// serve, so only "EA/placename" is narrowed to "placename". This pack holds the place-name
// layers and no enumeration areas at any vintage, and claiming the EA framework would claim
// data we do not hold. Stats SA approved that narrowing on 27 October 2026, answering the
// 20 October confirmation with "Your wording is acceptable", so this is the live text and it
// is theirs apart from that one word.
const STATS_SA_CENSUS_2022 = {
  source: "Statistics South Africa",
  text: "Boundaries © Statistics South Africa, Census 2022 main place / sub-place framework",
  url: "https://www.statssa.gov.za/",
  license: "Stats SA copyright and licensing terms; not resold as a standalone product",
  statement:
    'Fascia uses the official Statistics South Africa ("Stats SA") 2022 placename ' +
    "geographic framework as the underlying spatial reference layer, acknowledges Stats SA " +
    "as the source and rights holder of that placename framework, and confirms that the " +
    "placename boundaries are not supplied, sold, or charged for as a standalone product " +
    "but are made available only in accordance with Stats SA's applicable copyright and " +
    "licensing terms; any fees charged by Fascia relate solely to Fascia's proprietary " +
    "data, analysis, outputs, or other value-added commercial content created by Fascia " +
    "and spatially linked to the placename boundary framework.",
};

// Survey of India, Administrative Boundary Database 2025 -- the `in-abdb-2025` generation.
//
// ACKNOWLEDGEMENT IS A CONDITION OF THE PERMISSION, not a courtesy. The Online Maps Portal team
// answered on 15 October 2026 that no prior permission is required for the ABDB, that no
// alteration is permitted, and that "due acknowledgement to Survey of India must be provided in
// the publication". Two of those three were enforced in code from the day the pack was built --
// `geometry_export: false` carries the no-alteration reading -- and the third was not. This
// object lived inline in ingest-soi.js and was recorded WITHOUT `attribution_required`, so
// packFacts() skipped it and the credit reached no response, while packs/SOURCES.md said "the
// acknowledgement rides on every response carrying these cells". Fixed 29 October 2026, before
// the pack is served anywhere. See packs/SOURCES.md § Survey of India conditions of use.
//
// NO `statement`, DELIBERATELY. The contract defines that field as the acknowledgement "in that
// rights holder's own words, present only where one has been supplied". Stats SA supplied theirs
// and approved a narrowing of it, so they have one. Survey of India prescribed no form of words
// at all -- only that acknowledgement be given -- so writing a sentence here and serving it in
// `statement` would tell a host that SOI approved wording they have never seen. `text` is the
// acknowledgement, and it is what their condition asks for.
// Urban Redevelopment Authority, Singapore Open Data Licence 1.0 -- the whole Singapore pack.
//
// THE CREDIT FOLLOWS URA'S OWN TEMPLATE rather than a sentence of our own. They publish one, and it
// names the dataset and the date of access as well as the source, which is more than any other
// credit in this file carries. Where a template exists, using it is the difference between
// acknowledging a custodian and acknowledging them in a form they asked for.
//
// THE LICENCE VERSION IS IN THE STRING, deliberately. The Singapore Open Data Licence says the
// agency may issue new versions and that continued use is acceptance of the new version, so
// "Singapore Open Data Licence" alone cannot say which terms a pack was loaded under -- and a
// licence that can change without a letter is one whose version belongs in the record.
const URA_SINGAPORE_MASTER_PLAN = {
  source: "Urban Redevelopment Authority",
  text: "Contains information from URA Master Plan Subzone Boundary, made available under the terms of the Singapore Open Data Licence version 1.0",
  url: "https://data.gov.sg/open-data-licence",
  license: "Singapore Open Data Licence version 1.0: use, modify and adapt, including derived analyses, commercially or non-commercially; acknowledgement required",
};

// REDISTRIBUTION IS NAMED IN THE LICENCE STRING FROM 2 DECEMBER 2026, and it is their word
// rather than our summary. Their 15 October permission said "no alteration or modification"; the
// reply to the derived-counts letter says "no prior permission is required for undertaking such
// analysis provided the geometry of the ABDB dataset is not altered, modified or redistributed in
// any form". Redistribution is the half that governs us, because the reading we applied in their
// favour on 15 October -- nothing geometric derived from the ABDB leaves the service -- is now the
// reading their own words require rather than a courtesy of ours.
//
// `source` and `text` are unchanged and pinned in scripts/credit-string-pins.js. `license`
// is not pinned and IS served, so this moves the wire for an India response -- and India is not in
// production, so no host has read either version.
const SURVEY_OF_INDIA_ABDB = {
  source: "Survey of India",
  text: "© Survey of India, Administrative Boundary Database",
  url: "https://surveyofindia.gov.in/pages/administrative-boundary-data-base-abdb-",
  license: "Permission confirmed 2026-10-15/16 and 2026-12-02: analysis permitted without prior permission; no alteration, modification or redistribution of the geometry; acknowledgement required; NGP 2022",
};

// OpenStreetMap contributors, ODbL 1.0 -- the locality (`LOC`) tier of the India pack.
//
// The locality layer recorded `source`, `license` and `url` as loose provenance keys from the day
// it was built and recorded no credit object at all, so packFacts() had nothing to push: a
// response carrying OSM-derived cells carried no OSM credit. The streets layer has always been
// credited in the documentation and the locality tier was simply never wired up. Fixed
// 29 October 2026.
//
// `text` is the form the OSM copyright page itself names, which is why it is not paraphrased.
// No `statement`, for the reason given above the SOI constant: ODbL prescribes that attribution
// be given and names this short form, and it does not supply a longer sentence of its own.
//
// THE METHOD URL IS NOT IN HERE. ODbL share-alike is met by publishing the method, and that URL
// belongs in the layer's provenance (`method` in ingest-osm-places.js), not in the credit a host
// renders. Adding an unenumerated key to a credit object is how a host's transport quietly drops
// things -- three components have already gone that way on one host's transport, and our own host
// record names them. That record is not cited here: this file is published, and the citation
// would name the host.
// Google Open Buildings v3, CC BY 4.0 -- the building counts of every pack that uses them.
//
// AN OBJECT, BECAUSE A STRING IS A CREDIT NOTHING CAN EMIT. ingest-buildings.js recorded
// `attribution: "(c) Google Open Buildings (Sirko et al. 2021, arXiv:2107.12283)"` -- free text,
// with no `attribution_required` beside it. packFacts() pushes a credit only where both are
// present AND the credit is an object, so that layer recorded an acknowledgement in a shape the
// API could not read, and the API carried a hardcoded copy of its own instead.
//
// THE PAPER CITATION IS NOT IN HERE, and it was until 1 December 2026. A credit object is served:
// every key of it goes on the wire inside an `Attribution`, and `cite` is declared nowhere in
// contracts/openapi/places.v1.yaml -- so the field would have reached hosts undocumented the
// first time a pack's own Google credit was read, which is exactly what repairing South Africa's
// loaded packs does. It also made this object differ from the API's BUILDINGS_ATTRIBUTION by one
// key, and two copies of a credit that differ are what scripts/check-osm-credit.js exists to
// catch. The citation now sits beside `dataset` and `license` in the layer's provenance, which is
// where a fact about the source belongs rather than inside the acknowledgement for it.
const GOOGLE_OPEN_BUILDINGS = {
  source: "Google Open Buildings",
  text: "\u00a9 Google Open Buildings",
  url: "https://sites.research.google/gr/open-buildings/",
  license: "CC BY 4.0",
};

const OSM_ODBL = {
  source: "OpenStreetMap contributors",
  text: "© OpenStreetMap contributors",
  url: "https://www.openstreetmap.org/copyright",
  license: "Open Database License (ODbL) 1.0",
};

// Municipal Demarcation Board -- the ADM1-ADM4 polygons, every vintage and both routes.
//
// WE TOLD THE CUSTODIAN WE DO THIS, IN WRITING, AND WE DID NOT. The letter sent to the MDB on
// 21 October 2026 says: "We credit the Municipal Demarcation Board as the source wherever those
// boundaries are used." Measured against production on 31 October 2026, no response that carries
// those boundaries credited them, and `GET /v1/places/generation` -- which docs/API.md calls "the
// whole display duty for that country and generation" -- named three rights holders of six.
// `GET /v1/places/geojson?kind=ward` returned MDB ward polygons under a credit to Statistics
// South Africa and OpenStreetMap, neither of whom supplied a cell in it.
//
// The cause is the same one found twice on 29 October 2026 and fixed twice without being swept:
// ingest-mdb.js recorded `polygons_adm` with a `license` and no `attribution_required`, so
// packFacts() skipped it. Survey of India and the OSM locality tier were the two layers somebody
// happened to be looking at; this is the oldest layer in the pack and nobody looked. Held now by
// scripts/check-pack-credits.js, which fails the build on a licensed layer that reaches no
// response -- the class rather than the instance.
//
// AN ACKNOWLEDGEMENT OF SOURCE, NOT AN ASSERTION OF COPYRIGHT. MDB demarcates municipal and ward
// boundaries; a provincial boundary is constitutional and not theirs to demarcate. "(c) Municipal
// Demarcation Board" across ADM1 would claim for them something they do not claim, so `text`
// credits them as the source of the layer, which is both true of all four levels and the wording
// the letter used.
//
// NO `statement`. The MDB prescribed no form of words -- their answer of 22 October 2026 was that
// the data is self-service, no licence and no fee. Writing a sentence here and serving it in
// `statement` would tell a host the MDB approved wording they have never seen. Same reasoning as
// the Survey of India constant above.
const MDB_DEMARCATION = {
  source: "Municipal Demarcation Board",
  text: "Administrative boundaries: Municipal Demarcation Board, South Africa",
  url: "https://www.demarcation.org.za/",
  license: "MDB open data; attribute the Municipal Demarcation Board",
};

// ZimStat -- the custodian behind Zimbabwe's ADM1-ADM3 polygons, and the second rights holder
// on that layer exactly as the MDB is on South Africa's.
//
// THE SAME TWO-PARTY SHAPE, and recorded before the layer was served rather than six weeks
// after. `polygons_adm` for ZW is the Zimbabwe National Statistics Agency's demarcation, and the
// second party is whoever publishes the copy we ingest. CC BY obliges crediting the licensor, so
// naming one of the two would be choosing which obligation to break. That lesson was paid for on
// South Africa's layer, which carried a licence string and no credit at all until 31 October
// 2026; it does not need paying for twice.
//
// THE PUBLISHER CHANGED ON 3 DECEMBER 2026 AND THE CUSTODIAN DID NOT. The layer was first loaded
// from geoBoundaries gbOpen, whose metadata names "OCHA ROSEA, Zimbabwe National Statistics
// Agency" as its source, so this credit read "Reaches us under geoBoundaries' CC BY 3.0 IGO
// publication via OCHA ROSEA". It now comes from OCHA's own Common Operational Dataset
// cod-ab-zwe, one step closer to ZimStat and under CC BY-IGO, so the route named here is OCHA's
// and geoBoundaries is out of the chain. Crediting a party who no longer supplies anything is
// the production defect of 31 October 2026 read in the other direction, and is why this string
// moved rather than being left as a true-enough description.
//
// NO SEPARATE LICENCE LINE OF THEIR OWN, unlike the MDB. ZimStat's boundaries reach us only
// through the CC BY-IGO publication, and no ZimStat licence for the underlying data has been
// read. So this credit names the custodian and says where the terms come from, instead of
// asserting terms nobody here has seen -- the distinction vintages.js draws between read and
// asserted, applied to a licence.
const ZIMSTAT_BOUNDARIES = {
  source: "Zimbabwe National Statistics Agency",
  text: "Administrative boundaries: Zimbabwe National Statistics Agency (ZimStat)",
  url: "https://www.zimstat.co.zw/",
  license: "Reaches us under OCHA's CC BY-IGO Common Operational Dataset cod-ab-zwe; attribute ZimStat",
};

// OCHA -- the publisher of the Common Operational Datasets, and the second rights holder on any
// COD-sourced administrative layer. ingest-cod.js pairs this with the country's custodian.
//
// WHY A SEPARATE CONSTANT FROM GEOBOUNDARIES_GBOPEN rather than a reworded one. Both are
// republishers of administrative boundaries, so one credit covering "the republisher" is a
// tempting simplification, and it would be wrong in a way that matters: they publish under
// different licences (CC BY-IGO against CC BY 3.0 IGO), from different organisations, and a pack
// records which one it actually read. South Africa still comes through geoBoundaries. A shared
// constant would make the two indistinguishable in a credit, which is precisely the question a
// credit exists to answer.
//
// THE ORGANISATION NAMED IS THE ONE ON THE DATASET. HDX gives cod-ab-zwe's organisation as "OCHA
// Field Information Services Section (FISS)", read from their API on 3 December 2026 -- not OCHA
// ROSEA, which is the regional office geoBoundaries names as its own upstream for the same
// boundaries. Two offices of one agency, and the credit names whichever one published the file
// that was read.
const OCHA_COD = {
  source: "OCHA",
  text: "Boundaries via OCHA Common Operational Datasets (Field Information Services Section)",
  url: "https://data.humdata.org/dataset/cod-ab-zwe",
  license: "CC BY-IGO",
};

// geoBoundaries -- the route the ADM1-ADM4 polygons reach us by, and a second rights holder on
// one layer.
//
// `polygons_adm` is a two-party layer: the MDB demarcated the boundaries and geoBoundaries
// publishes the copy we actually ingested, under CC BY 3.0 IGO, by way of OCHA ROSEA. CC BY
// requires crediting the licensor, so representing only one of the two would be choosing which
// obligation to break. That is why packFacts() now accepts a LIST of credits for one layer: the
// provenance shape allowed exactly one per layer, which quietly made a two-party chain
// unrepresentable and is part of why this went unnoticed.
//
// THE 2026 WARD LAYER LEAVES THIS CHAIN. From 4 November 2026 the wards come straight from MDB's
// own portal, so geoBoundaries is the publisher of ADM1-ADM3 only and `polygons_ward_mdb` carries
// the MDB credit alone. mergeCredits() unions the layer lists, so the MDB appears once naming both
// layers and geoBoundaries once naming one.
//
// NO `statement`, AND THE CITATION FORM IS NOT SETTLED. geoBoundaries asks to be cited in a
// particular academic form which we have not confirmed with them. Crediting them by name under the
// licence they release is defensible and is strictly better than the nothing that was served
// before; the exact form is a letter, as it was for Stats SA, Survey of India and the MDB. Recorded
// as an open item in packs/SOURCES.md rather than guessed at here.
const GEOBOUNDARIES_GBOPEN = {
  source: "geoBoundaries",
  text: "Boundaries via geoBoundaries (gbOpen), after OCHA ROSEA",
  url: "https://www.geoboundaries.org/",
  license: "CC BY 3.0 IGO",
};

// GeoNames -- the `points_geonames` layer, CC BY 4.0, credited nowhere until 31 October 2026.
//
// The second layer the sweep found. ingest-geonames.js recorded `license: "CC BY 4.0"` and no
// credit, and `GET /v1/places/geonames` carries no `attribution` field at all -- not an empty one,
// none -- so a host rendering GeoNames dots had nothing to show even if it looked. The populated
// places are labels rather than harvest cells, which is probably why nobody looked; a licence
// condition does not weaken with the importance of the layer.
//
// `© GeoNames` is the short form GeoNames' own pages use, with the link the licence asks for. No
// `statement`: they prescribe none.
const GEONAMES_CCBY = {
  source: "GeoNames",
  text: "© GeoNames",
  url: "https://www.geonames.org/",
  license: "CC BY 4.0",
};

// The United States Census Bureau -- the `polygons_tiger` layer, and the first credit here for a
// source that claims NO COPYRIGHT AT ALL while still asking to be acknowledged.
//
// NO `license` KEY, DELIBERATELY, and it is the whole point of this constant. Every other credit
// in this file names terms under which somebody granted something. The Bureau grants nothing
// because there is nothing to grant: "Copyright protection is not available for any work of the
// United States Government (Title 17 U.S.C., Section 105)." Writing a licence string here would
// name a grant nobody made, which is the one thing docs/DESIGN-us-pack.md decided this pack would
// not do. The rights position is recorded on the layer instead, as `no_rights_claimed_stated`
// with the three siblings that say who stated it, when, and where it can be read.
//
// WHERE THE WORDS COME FROM, AND WHY NOT FROM THE REPLY. The Geography Division answered our
// letter on 14 December 2026, and their answer is section 1.2 of their own technical documentation
// with two insertions. The documentation is what gets quoted, because a host can open it: the
// reply is private correspondence and could never satisfy the "where it was read" key. The reply
// is corroboration of a primary source rather than the primary source.
//
// `text` NAMES THE VINTAGE, following the two Stats SA credits and for the reason
// scripts/check-credit-strings.js enforces: two credits from one holder must differ in `text`, or
// a host that keys on holder-plus-text silently drops one. A 2027 release is a second credit, not
// an edit of this one.
//
// THE MARK IS CARRIED WITH ITS SYMBOL BECAUSE SECTION 1.1 ASKS FOR IT -- "Census Bureau
// trademarks, when used in reference to the nature of the product, should be accompanied by the
// (registered) symbol [...] where convenient." It is convenient. The same section forbids the mark
// "as or within the proprietary product names of any commercial product" and allows it "to refer
// to the nature of such a product", which is exactly what a source credit does and is the reason
// naming it here is the permitted use rather than a risk.
//
// THE LICENCE CELL WAS BLANK FOR A WEEK AFTER THEY ANSWERED, WHICH IS WHY THESE TWO FIELDS SAY
// WHAT THEY SAY. The Bureau replied on 14 December 2026 with the statute and the citation request.
// Both credits already carried `statement` quoting that reply -- and neither carried `license`, so
// the generated provenance record printed "Not recorded. Ask us before relying on it" and the
// in-step check PINNED that at two. On 21 December that record was published saying it, a week
// after the answer arrived, with the answer sitting one field away in the same object.
//
// IT WAS A HOST WHO SURFACED IT, AND NOT BY REPORTING IT. A host read the published record,
// noticed that the required-wording section quoted Title 17 two headings below the empty cells,
// and wrote that a required credit is not a licence grant, so "Not recorded" was the honest cell.
// That was generous about a record which was simply behind its own evidence. The blank was not
// honesty, it was staleness, and what makes it worth a comment is that nothing in this repository
// could have caught it: every check here asks whether the record matches the credit objects, and
// the credit objects were the thing that was out of date. They matched perfectly.
//
// NOTHING IS OUTSTANDING WITH THE BUREAU, AND THESE CELLS SAID OTHERWISE FOR FIVE DAYS.
//
// WHAT HAPPENED. Both licences ended "The repackaging display duty is asked and unanswered". The
// Geography Division ANSWERED it on 18 December 2026 -- "This statement is complete" of the
// section 1.1 statement we proposed, and "Yes, this satisfies our criteria" of the per-response
// credit -- and docs/LETTER-census-repackaging-and-derived-counts.md records the reply in full and
// states in terms: "Nothing is outstanding with the Census Bureau." The sentence stayed in these
// two strings until 23 December, reached production in pack_meta, reached the published reference,
// the published examples and the published provenance, and went to a host in a note on
// 22 December. It was caught by someone on our side asking why the attributions were not all
// answered for the United States; they were, and this code was the thing still saying otherwise.
//
// THE SAME TWO CELLS HAD THIS FAULT CORRECTED FIVE DAYS EARLIER, WHICH IS THE PART TO SIT WITH.
// Contract 0.48.4, on 21 December, exists for it: these cells read "Not recorded. Ask us before
// relying on it" FOR A WEEK AFTER THE CUSTODIAN HAD ANSWERED, and that release says so in those
// words. The repair rewrote the string and left the next sentence in it stale for the identical
// reason, three days after its own answer had arrived. A fix and the fault it was a fix for were
// in the same string, at the same time, written by the same hand.
//
// WHY A DATE WOULD NOT HAVE SAVED IT, which is the conclusion a first attempt at this got wrong.
// On 22 December docs/DESIGN-us-pack.md argued the fault was that the claim carried no date, and
// planned to date it. Dating a false sentence makes it a precisely dated false sentence. The
// evidence that note leaned on -- that the first host to quote the claim had to supply the date
// for the quote to say anything -- is real and is still worth keeping, but it was read as
// "this needs a date" when it also showed that nobody, us included, was checking whether it was
// still true. The control that catches this is not a date format.
//
// WHAT THERE IS NO CHECK FOR, STATED PLAINLY. No instrument in this tree can ask whether a
// custodian has replied; scripts/generate-provenance.js compares these objects against a document
// we also write. Both are ours. The one external record is the letter file, and the letter file
// was right. So the gap is between a correspondence record and a code constant, and the only thing
// that closes it is reading the former before editing the latter.
//
// WHAT IS STILL THE HOST'S TO DO, and it is not an open question. Section 1.1 asks a repackager to
// display a conspicuously placed statement; the Bureau approved ours. It is NOT in `statement`,
// because `statement` is defined at the top of this file as the acknowledgement in the rights
// holder's OWN words, and that text contains a sentence of ours -- "Fascia Places is not a Census
// Bureau product" -- which we offered to drop and which the Bureau asked us to keep, for their own
// reason. Approved by them is not authored by them, and the distinction is the whole reason the
// question was asked.
//
// SO IT HAS A FIELD OF ITS OWN, FROM 0.57.0, AND UNTIL THEN IT HAD NONE. This comment used to end
// "the licence therefore tells a host the statement exists and to ask for it. Carrying it in the
// pack is a contract question, not a credit one." The contract question is answered: it is carried,
// in `repackaging_statement`, declared beside `statement` and distinct from it for the reason above.
//
// WHAT THE OLD ANSWER COST, measured on 27 December 2026 rather than supposed. The approved wording
// appeared ZERO times in the published contract, zero in the published reference and zero in our
// source record, and was served on nothing. Its only copy outside this repository was in one note
// to one host -- and that note was the one that went missing for eight days. They searched for it,
// did not find it, wrote their own notice from the duty rather than from the words, and shipped it.
// Everything they could fetch told them to ask us, and nothing told them a question was outstanding,
// so the eight days nobody asked are the eight days the note was absent. "Ask us" is not a way of
// publishing something. It is a way of finding out later who did not ask.
//
// AND IT IS PINNED TO THE CORRESPONDENCE RATHER THAN TO THIS FILE. The comment above already names
// the gap it has to close -- between a correspondence record and a code constant, closed only by
// reading the former before editing the latter -- so a check now reads the letter and compares,
// instead of trusting whoever edits this line next.
//
const US_CENSUS_TIGER = {
  source: "U.S. Census Bureau",
  text: "Boundaries: U.S. Census Bureau, TIGER/Line\u00ae Shapefiles, 2026",
  url: "https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html",
  license:
    "No copyright: a work of the United States Government, Title 17 U.S.C. Section 105, "
    + "confirmed by the Geography Division on 2026-12-14. Cite the Census Bureau as the "
    + "geography source; TIGER/Line is their registered trademark. The Census Data API terms "
    + "of service do NOT reach the shapefile downloads. The section 1.1 repackaging statement "
    + "was confirmed complete by the Geography Division on 2026-12-18 -- a repackager must "
    + "display it, and from 0.57.0 it is on this credit as `repackaging_statement` rather than "
    + "something to ask for. Nothing is outstanding with the Bureau",
  // THE SECTION 1.1 STATEMENT, APPROVED AND NOT AUTHORED. See the comment above this constant for
  // why it is not in `statement`. Reproduced from the letter of 17 December 2026 that the Geography
  // Division answered on 18 December with "This statement is complete", with ONE SUBSTITUTION: the
  // letter writes the registered-trademark mark as `(R)` and this string writes it as `\u00ae`.
  //
  // THE BUREAU CONFIRMED THAT SUBSTITUTION ON 29 DECEMBER 2026. Asked which form the approval
  // covers, the Geography Division answered: "Yes; either form is acceptable -- parenthesis-R or
  // the single registered sign character." So this string is approved as it stands. It was not
  // approved as it stood between 27 and 29 December, and the paragraphs below are kept rather than
  // deleted because what they describe was true then and is the reason the question was asked.
  //
  // WHAT THAT SUBSTITUTION IS NOT. It is NOT a rendering artifact of our record. This was written
  // on 27 December 2026 claiming it was -- that the letter said `(R)` only because the note lint
  // holds a sent body to ASCII, so `\u00ae` was simply the same mark written properly. That reading
  // is refuted by the lint's own comment, which has said since it was written that a body is to be
  // WRITTEN in ASCII and not transformed on the way out, because the file IS the record of what the
  // recipient received and a fold at extraction would quietly make that false. So the Bureau was
  // shown `(R)`. "This statement is complete" was said about a string containing `(R)`.
  //
  // WHY THE SUBSTITUTION IS STILL MADE. The Bureau's own publications write the mark as `\u00ae`,
  // and the `statement` field below -- quoted from their documentation rather than drafted by us --
  // carries `TIGER/Line\u00ae`. Serving `(R)` beside a `text` field that carries the mark would
  // print one holder's mark two ways in one response. The substitution is almost certainly
  // immaterial, and "almost certainly" is the exact register this file exists to refuse, so it was
  // recorded as a decision of ours rather than as a property of the approved text, and a letter was
  // owed. THAT LETTER WENT ON 28 DECEMBER AND WAS ANSWERED ON THE 29TH. The two characters are no
  // longer our choice: they are one of two forms the holder has said are both acceptable. What the
  // refusal to normalise bought was a question worth asking, which is the whole argument for the
  // register, so the reasoning stays recorded even though its conclusion has been overtaken.
  //
  // FOUND BY A HOST, not by us: they diffed their displayed notice against the one in our letter,
  // found the mark was the only difference between the two, and declined to change two characters
  // on a guess about which form was approved. They were right to refuse, and right that it was ours
  // to ask rather than theirs to infer. They now have an answer instead of a guess, and so do we.
  repackaging_statement:
    "This service redistributes data derived from the U.S. Census Bureau's TIGER/Line\u00ae "
    + "Shapefiles. TIGER/Line\u00ae is a registered trademark of the U.S. Census Bureau. Fascia "
    + "Places is not a Census Bureau product, and the Census Bureau has not reviewed or approved "
    + "it. The boundary information is for statistical data collection and tabulation purposes "
    + "only; its depiction and designation for statistical purposes does not constitute a "
    + "determination of jurisdictional authority or rights of ownership or entitlement, and it is "
    + "not a legal land description. No warranty is made by the Census Bureau as to the positional "
    + "or attribute accuracy of the data.",
  statement:
    "Copyright protection is not available for any work of the United States Government "
    + "(Title 17 U.S.C., Section 105). Thus, you are free to reproduce census materials as you "
    + "see fit. We would ask, however, that you cite the Census Bureau as the source. "
    + "TIGER/Line\u00ae is a registered trademark of the Census Bureau. No warranty, expressed or "
    + "implied, is made with regard to the accuracy of the data in the TIGER/Line Shapefiles, and "
    + "no liability is assumed by the United States Government in general, or the Census Bureau "
    + "specifically, as to the positional or attribute accuracy of the data. The boundary "
    + "information in the TIGER/Line Shapefiles is for statistical data collection and tabulation "
    + "purposes only. Their depiction and designation for statistical purposes does not constitute "
    + "a determination of jurisdictional authority or rights of ownership or entitlement and are "
    + "not legal land descriptions.",
};

// THE COUNTS ARE A DIFFERENT PRODUCT OF THE SAME CUSTODIAN, AND THAT IS WHY THIS ENTRY EXISTS.
// US_CENSUS_TIGER credits the BOUNDARIES: TIGER/Line shapefiles, vintage 2026. `population` and
// `housing_units` come from the 2020 Decennial Census Demographic and Housing Characteristics
// file, read through the Census Data API. Same Bureau, different product, different vintage --
// and a credit that named TIGER/Line for a population figure would be a false statement about
// where that figure came from, which is the exact fault the India locality layer was fixed for.
//
// THE VINTAGE GAP IS IN THE CREDIT TEXT ON PURPOSE. The boundary is 2026 and the count is 2020,
// six years apart, and a host rendering "population 4,114" beside a 2026 boundary should be able
// to see which year each half belongs to without reading the contract. For the 83,531 tracts that
// join, the boundaries are the same in both vintages -- measured, identical GEOIDs -- so the join
// is sound rather than approximate. It will not be sound across the 2030 census, when tracts are
// redefined nationally, and this credit is where that shows.
//
// NO TRADEMARK SENTENCE AND NO TIGER/Line DISCLAIMER. Those belong to the shapefiles and are
// carried by US_CENSUS_TIGER. What is owed here is the citation request, which the Bureau's
// section 1.2 makes of census materials generally and which their Geography Division confirmed in
// writing on 18 December 2026 ("This statement is complete", "Yes, this satisfies our criteria").
const US_CENSUS_DECENNIAL_2020 = {
  source: "U.S. Census Bureau",
  text: "Population and housing units: U.S. Census Bureau, 2020 Decennial Census, "
    + "Demographic and Housing Characteristics",
  url: "https://www.census.gov/programs-surveys/decennial-census/decade/2020/2020-census-results.html",
  license:
    "No copyright: a work of the United States Government, Title 17 U.S.C. Section 105, "
    + "confirmed by the Geography Division on 2026-12-14. Cite the Census Bureau as the "
    + "source. Free to produce data for their geographies and share it with third parties. "
    + "The Geography Division confirmed on 2026-12-18 that this citation satisfies their "
    + "criteria. Nothing is outstanding with the Bureau",
  statement:
    "Copyright protection is not available for any work of the United States Government "
    + "(Title 17 U.S.C., Section 105). Thus, you are free to reproduce census materials as you "
    + "see fit. We would ask, however, that you cite the Census Bureau as the source. Counts are "
    + "from the 2020 Decennial Census and are reported against boundaries of a later vintage; no "
    + "warranty, expressed or implied, is made with regard to their accuracy, and no liability is "
    + "assumed by the United States Government in general, or the Census Bureau specifically.",
};

module.exports = {
  STATS_SA_CENSUS_2011,
  STATS_SA_CENSUS_2022,
  SURVEY_OF_INDIA_ABDB,
  URA_SINGAPORE_MASTER_PLAN,
  OSM_ODBL,
  GOOGLE_OPEN_BUILDINGS,
  MDB_DEMARCATION,
  ZIMSTAT_BOUNDARIES,
  GEOBOUNDARIES_GBOPEN,
  OCHA_COD,
  GEONAMES_CCBY,
  US_CENSUS_TIGER,
  US_CENSUS_DECENNIAL_2020,
};
