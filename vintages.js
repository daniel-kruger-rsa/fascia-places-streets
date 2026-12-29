// What vintage each layer of a pack represents, and when that vintage stops describing
// what is in force.
//
// WHY THIS EXISTS. The ZA generation is named `mdb-zaf-2020`, and until 21 October 2026 that
// year was an assertion in a string: pack_meta recorded which geoBoundaries commit the polygons
// came from and never the year those boundaries represent. Someone had to read the upstream
// metadata by hand to answer "are we on the 2026 wards?" -- which is the sort of question a
// pack should answer about itself.
//
// KEYED BY GENERATION, because a generation names a vintage. The same layer key means a
// different year in two generations: `places_census` is 2011 in `mdb-zaf-2020` and 2022 in
// `stats-sa-2022`. An earlier draft keyed only on the layer, which would have served the
// 2011 year for 2022 cells -- the same mistake the credit avoids by being generation-keyed.
//
// TWO DIFFERENT THINGS, kept apart because conflating them makes one of them a lie:
//
//   superseded_by    a newer vintage of this layer exists. It does not make ours wrong. A
//                    census is a snapshot, and the 2011 snapshot is still a true description
//                    of 2011.
//   superseded_from  a date after which ours no longer describes what is in force. Only
//                    meaningful where "in force" is a real idea, which for boundaries means
//                    the administrative ones: a ward exists because a delimitation says so.
//
// READ OR ASSERTED, and every entry says which. geoBoundaries ships a metaData.json, so the
// ADM layers' year is read from the source and this file adds only the supersession.
// Stats SA's shapefiles carry no such file, so their year is asserted from the name of the
// release we were sent -- which is weaker evidence, and a reader who cannot tell the two apart
// will trust an assertion the way they trust a measurement. Facts about what replaces what are
// always curated here, because no source publishes its own obsolescence.

// The administrative layers are the same 2020 demarcation in every ZA generation: cutting the
// census layer over to 2022 does not re-source the wards. So the facts are written once and
// shared, rather than copied per generation and drifting.
//
// South Africa's wards are the live case. The Municipal Demarcation Board's 2024/2026
// delimitation was handed to the Electoral Commission in December 2025, and the new wards take
// effect on election day -- 4 November 2026, formally proclaimed. From that morning this pack's
// ADM4 layer describes wards that no longer exist, with nothing in the data to say so. A host
// would have had no way to tell, which is the same failure shape as a readiness flag that
// reports ready while nothing works.
//
// Only ADM4 moves. The MDB decided NOT to redetermine municipal boundaries before these
// elections, so South Africa keeps its 257 municipalities and ADM1-ADM3 stay as they are. That
// is recorded as a positive fact rather than left to inference, because "there is an election,
// so the boundaries change" is the obvious assumption and it is wrong for three of the four.
const MDB_2020 = {
  ADM4: {
    superseded_by: "MDB ward delimitation 2024/2026",
    superseded_from: "2026-11-04",
    note:
      "Wards for the 2026-27 local government elections: 4,485, counted from the MDB's own " +
      "feature service on 22 Oct 2026. The new boundaries take effect on election day, " +
      "proclaimed for 4 November 2026, so this layer is current until then and describes " +
      "wards that do not exist afterwards. Local and district municipalities are unchanged " +
      "for 2026 at 213 and 52, also counted from MDB rather than inferred from reporting.",
    source: "https://www.demarcation.org.za/ward-delimitation-2024-2026/",
  },
};

// Census place names. Dated supersession does not apply: a census is a snapshot rather than
// something in force, and the 2011 sub-places remain a true description of 2011. A newer
// vintage exists and a pack may not have cut over to it, which is a fact about us rather than
// about the data.
const CENSUS_2011 = {
  vintage: "2011",
  vintage_source: "asserted: the release supplied is Stats SA Census 2011 main place / sub-place",
  superseded_by: "Stats SA Census 2022 place names",
  superseded_from: null,
};
const CENSUS_2022 = {
  vintage: "2022",
  vintage_source: "asserted: the release supplied is Stats SA Census 2022 Placenames (MainPlace2022, SubPlace2022)",
  // Nothing newer exists. The next census is a decade out, and claiming a supersession that
  // has not happened would put a false date in front of a host.
  superseded_by: null,
  superseded_from: null,
};

// The OSM-derived locality tier. A crowd-sourced gazetteer is unlike every other layer here, and
// the difference decides what may be written:
//
//   vintage          the extract's replication date, not a year. OSM has no editions, so "2026"
//                    would be a rounding of a fact we hold exactly. It is also in every locality
//                    id -- `fascia-loc:<vintage>:<type>/<osm_id>` -- so it is already load-bearing.
//   superseded_by    always true and still worth saying: a newer extract exists the day after
//                    ours, because OSM is edited continuously. A host that reads this field as
//                    "ours is wrong" would be wrong, which is why the file keeps the two ideas
//                    apart -- see the header.
//   superseded_from  NULL, and not by omission. Nothing proclaims a locality. "In force" is a
//                    real idea for a ward because a delimitation says so; there is no authority
//                    behind a neighbourhood's name, which is the whole reason this tier is
//                    labelled unofficial. A date here would invent one.
//
// THE VINTAGE IS WRITTEN HERE AND READ FROM THE PBF, AND THE INGEST REFUSES IF THEY DISAGREE.
// Two copies of one fact is the drift this repo keeps finding -- the OpenStreetMap credit was
// wrong in two published documents on 29 October 2026 because a check covered code and not
// documents. So this copy exists to pin which extract a generation is allowed to be built from,
// the ingest reads the real one out of `osmosis_replication_timestamp`, and a mismatch stops the
// load rather than producing a pack whose ids say one date and whose layer metadata says another.
const OSM_PLACES_261019 = {
  LOC: {
    vintage: "2026-10-19",
    vintage_source:
      "read: osmosis_replication_timestamp in the header of south-africa-261019.osm.pbf, "
      + "cross-checked against this entry by ingest-osm-places.js",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "OpenStreetMap is edited daily, so a newer extract always exists and this layer is a "
      + "dated snapshot rather than an edition. It is not superseded in the sense the ward "
      + "layer is: no authority proclaims a locality, so there is no date after which these "
      + "names stop being in force. Re-ingest to move the vintage; the id seed contains it, so "
      + "a new extract means new ids and a crosswalk, not an update in place.",
  },
};

// The streets layer, OSM-derived like the localities, and a date per generation rather than one
// shared entry -- because the two ZA generations were built from different extracts, which is
// exactly what a vintage is for.
//
// WRITTEN HERE AND READ FROM THE PBF, AND THE INGEST REFUSES IF THEY DISAGREE, the same
// arrangement as the locality tier. The vintage is the extract's own replication timestamp,
// which `ingest-streets.js` has always recorded as a loose provenance key -- a read fact,
// written where `/v1/places/layers` could not see it. The copy below pins which extract a
// generation is allowed to hold, so a re-ingest against a different one stops rather than
// quietly moving the layer's meaning.
//
// BOTH DATES WERE READ OFF PRODUCTION, not reconstructed. They were unreadable until 29 October
// 2026, when `stats-entry.sh` gained a read-only `pack-facts` verb: these layers are built on a
// workstation and transferred, so their provenance exists only on the box, and the workstation
// copy had been overwritten. A fact we hold about data we serve, with no path to it.
const OSM_STREETS_261019 = {
  ST: {
    vintage: "2026-10-19",
    vintage_source:
      "read: osm_replication_timestamp 2026-10-19T20:21:11Z recorded by ingest-streets.js from "
      + "the header of south-africa-261019.osm.pbf, sha256 12296c46…",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      // "which DEPLOY.md § 5b requires" until 3 December 2026. A note is copied verbatim into
      // pack_meta, so it is written for whoever reads the pack -- and our deployment guide is not
      // a file they can open. The fact survives without the citation; the comment below keeps the
      // reasoning, because a comment in the published method is about the method rather than
      // addressed to a reader of a pack.
      "The SAME extract as this generation's locality tier -- byte for byte, sha256 12296c46… "
      + "on both -- so one download produced both OSM-derived layers and they cannot disagree "
      + "about what OpenStreetMap said that day. Pinned via a dated extract URL, which our "
      + "deployment procedure requires for the Census 2022 cutover so the pack is reproducible.",
  },
};

// The 2020 generation's streets came from Geofabrik's `latest`, a URL that moves daily, so that
// extract is gone and cannot be re-downloaded -- DEPLOY.md says so, and it is the reason § 5b
// now requires a dated URL. The date is still a read fact: the ingest read it out of the pbf
// header at the time and the pack has carried it ever since. The evidence is therefore our own
// record rather than a file anyone can re-check, and vintage_source says which.
const OSM_STREETS_LATEST_260921 = {
  ST: {
    vintage: "2026-09-21",
    vintage_source:
      "read: osm_replication_timestamp 2026-09-21T20:21:51Z recorded by ingest-streets.js from "
      + "the header of south-africa-latest.osm.pbf, sha256 487ad72e… -- that URL has since "
      + "moved, so this pack_meta record is the only remaining evidence of which extract it was",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "A DIFFERENT extract from this generation's sibling `stats-sa-2022`, four weeks earlier, "
      + "which is the whole reason /v1/places/layers honours ?generation= -- a host comparing "
      + "the two during a cutover is told the streets differ as well as the census cells.",
  },
};

// Zimbabwe's streets, 3 December 2026. Pinned from the start rather than retrofitted, which is
// the one thing South Africa's two streets entries above could not be: `mdb-zaf-2020` was built
// from `-latest`, that URL has since moved, and its own vintage_source has to say that the
// pack_meta record is the only remaining evidence of which extract it was.
// Zimbabwe's locality tier, 3 December 2026. THE SAME EXTRACT AS ITS STREETS LAYER, byte for
// byte -- both carry sha256 424bf465… and replication 2026-12-01T20:58:13Z -- so one download
// produced both OSM-derived layers and they cannot disagree about what OpenStreetMap said that
// day. Same arrangement as ZA's stats-sa-2022, and worth stating because the alternative
// happened: mdb-zaf-2020's streets came from an extract four weeks older than its sibling's.
const OSM_PLACES_ZW_261201 = {
  LOC: {
    vintage: "2026-12-01",
    vintage_source:
      "read: osmosis_replication_timestamp 2026-12-01T20:58:13Z recorded by "
      + "ingest-osm-places.js from the header of zimbabwe-261201.osm.pbf, sha256 424bf465…",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "952 localities, 951 of them parented to a WARD -- the first pack whose floor cell is not "
      + "called subplace, so the first to prove the parent chain follows the declared floor "
      + "rather than a hardcoded list. Built on a 250 m coverage tolerance rather than the 2000 m "
      + "default, because this extract is the whole country and the wards tile it exactly, so a "
      + "locality outside every cell is outside Zimbabwe: at 2000 m the pack held 28 foreign "
      + "settlements as parentless cells, and at 250 m it holds one, 80 m out on the Zambezi.",
  },
};

const OSM_STREETS_ZW_261201 = {
  ST: {
    vintage: "2026-12-01",
    vintage_source:
      "read: osmosis_replication_timestamp 2026-12-01T20:58:13Z recorded by ingest-streets.js "
      + "from the header of zimbabwe-261201.osm.pbf, sha256 424bf465…, 182,425,906 bytes",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "Zimbabwe's 1,961 wards tile the country exactly -- province union minus ward union is "
      + "0 km², all three levels measuring 390,773 km² -- so the 3,516 ways this run dropped "
      + "for falling outside every cell are across a land border rather than in a gap this "
      + "pack cannot describe. 8,800 streets over 782 wards; 14,745 km of 251,181 km of road "
      + "carries a name.",
  },
};

// GeoNames, and this one is ASSERTED rather than read, which the field says out loud.
//
// It was left blank on 29 October 2026 with a paragraph arguing the blank was correct, on the
// grounds that `ingest-geonames.js` records `zip_mtime` -- when WE downloaded the file, not when
// GeoNames cut the dump -- and that publishing a download time as a vintage puts an asserted
// date where a read one belongs. The reasoning was right about the evidence and wrong about the
// conclusion: `vintage_source` exists precisely so an assertion can be published AS an
// assertion, which is how Stats SA's census years are carried, and a blank tells a host nothing
// at all. A download date, labelled as one, is strictly more than nothing.
//
// WHAT IT IS AND IS NOT. GeoNames regenerates its country files daily and stamps no version in
// them, so there is no publication date to read. The download is within a day of the cut.
//
// THESE TWO ENTRIES NAMED A sha256 UNTIL 29 DECEMBER 2026 AND EACH WAS FALSE ON ONE MACHINE.
// GeoNames is the ONLY layer in this pack built on the serving box FROM THE BOX'S OWN DOWNLOAD.
// Every other layer is either transferred -- so the workstation's digest is the provenance of the
// rows actually served -- or built from a file scp'd over and re-verified on arrival, as URA's
// was on 29 December (the box reported the same b5cab26d72d4… the workstation had). GeoNames is
// neither: each deployment fetches its own copy, on its own day, of a file that changes daily.
// So a sha256 hardcoded here describes whichever machine the curator happened to be sitting at.
//
// MEASURED, both ends, 29 December 2026:
//
//   generation        this workstation   production      the constant claimed
//   stats-sa-2022     f0b0d85a…          04a5e6ac5493…   04a5e6ac…  right on the box, wrong here
//   mdb-zaf-2020      (none loaded)      04a5e6ac5493…   04a5e6ac…  right on the box
//   sg-mp-2019        b94c501a…          e788329e…       b94c501a…  right here, wrong on the box
//   sg-mp-2025        b94c501a…          e788329e…       b94c501a…  right here, wrong on the box
//
// So neither constant was reliably true; they were true on different machines. The Singapore one
// reached production by `stats-meta sg-mp-2019` on 28 December 2026 and hosts were served
// "sha256 b94c501a…" for a layer built from e788329e… -- false by the entry's OWN stated test,
// which was that the sha256 is what identifies the file exactly. The ZA entry was never wrong in
// production because it was curated from the box's own download; that is luck about where
// somebody stood, not a property of the design.
//
// THE DIGEST NOW LIVES WHERE IT IS MEASURED. `ingest-geonames.js` already records
// `zip_sha256` into `pack_meta.points_geonames` on every run, per deployment, for the file that
// deployment actually read -- the figures in the table above were read out of exactly that. These
// entries point at it instead of copying it. The date stays, labelled as the reference build's
// snapshot rather than a fact about the serving box, because `vintage` is a served field and a
// null would tell a host less than an approximate day does.
//
// THE PROPER FIX IS FOR THE INGEST TO COMPOSE THIS CLAUSE from the zip it read, the way URA's
// "read:" vintages are composed from the file in front of them, so that `vintage` is the serving
// box's snapshot date too. That is a larger change than this one and is not here. What is here is
// the removal of an assertion this file cannot make.
const GEONAMES_ZA_260921 = {
  GN: {
    vintage: "2026-09-21",
    vintage_source:
      "asserted: the date the reference build downloaded "
      + "https://download.geonames.org/export/dump/ZA.zip, 2026-09-21T11:04:49Z. GeoNames "
      + "regenerates its country files daily and stamps no version in them, so this is when a "
      + "snapshot was taken and not a date GeoNames published -- accurate to about a day. THE "
      + "FILE THIS DEPLOYMENT LOADED is identified by pack_meta.points_geonames.zip_sha256, "
      + "recorded by its own ingest; no constant here can name it, because every deployment "
      + "downloads its own copy on its own day",
    superseded_by: "a newer GeoNames daily dump, which exists continuously",
    superseded_from: null,
    note:
      "A daily snapshot of a continuously-edited gazetteer, like the OpenStreetMap layers and "
      + "unlike a census. Nothing is in force here, so there is no superseded_from: GeoNames "
      + "names places, it does not proclaim them. Whether one ZA.zip backs both ZA generations "
      + "is checkable rather than asserted: compare pack_meta.points_geonames.zip_sha256 across "
      + "them. On production, read 29 December 2026, both are 04a5e6ac5493… and it does.",
  },
};

// INDIA. The Survey of India Administrative Boundary Database, and the one vintage this file was
// missing for a whole country until 4 November 2026. `/v1/places/layers?country=IN` returned all
// ten levels with no vintage on any of them, because `packVintages` reads
// `sources[<layer>].vintages[<adm>]` and the India pack recorded none -- so the endpoint said
// nothing about what 79,082 Indian cells are of, and when the corrected ABDB arrives there would
// have been nothing for it to supersede. The same defect shape as the ZA locality tier on
// 29 October, one country wider.
//
// READ, not asserted, and the evidence is the custodian's own: SOI ship an ISO 19115 record in
// `Metadata_ABDB.zip` which identifies every level as `SOI/ABDB/VECTOR/50000/2025/<LEVEL>/INDIA`
// under series name ABDB, temporal extent 2022-2025, published May 2026. The year is in the
// identifier they assign, so it is read from the source rather than inferred from a filename.
const SOI_ABDB_2025 = {
  vintage: "2025",
  vintage_source:
    "read: series ABDB, identifier SOI/ABDB/VECTOR/50000/2025/<LEVEL>/INDIA in Survey of "
    + "India's ISO 19115 metadata (Metadata_ABDB.zip), temporal extent 2022-2025, published "
    + "May 2026",
  // SOI'S OWN WORDS, from their reply of 3 November 2026: "updation of administrative boundary
  // upto village level on our website is a continuous exercise. For any minute to major changes
  // will be published in our latest version. So it is requested kindly to download the data &
  // explore after every 3-6 months gaps." So a newer release always exists in principle, exactly
  // as for an OpenStreetMap extract, and for the same reason it carries no date.
  superseded_by: "a newer ABDB release, which Survey of India publishes continuously",
  // NO superseded_from, and this is the distinction MDB_2020 exists to make. An Indian
  // administrative boundary is a thing in force, but SOI proclaim no effective date and publish
  // continuously, so there is no morning on which these boundaries stop describing what is in
  // force. Naming one would put a false date in front of a host; the ward layer gets a date
  // because a delimitation proclaimed one.
  superseded_from: null,
  note:
    "Survey of India asked us on 3 November 2026 to re-download every 3-6 months, because "
    + "boundary updating to village level is continuous there. Our copy is pinned at "
    + "16 October 2026, so the first refresh falls due between January and April 2027. This "
    + "pack is also one slice rather than the country: 1 state, 36 districts, 359 sub-districts "
    + "and 44,262 villages, which is Maharashtra. A level reading 2025 here is a claim about the "
    + "slice we hold and not about India.",
  source: "https://onlinemaps.surveyofindia.gov.in/",
};

// India's localities, from the same Geofabrik extract the pack was built against. Recorded here
// on 4 November 2026 for a reason worth keeping: ingest-osm-places.js has published a LOC vintage
// since 29 October even with no curated entry, and India's locality load ran at 07:57 that
// morning -- before the fix landed. So the pack carries the extract date as a loose `vintage` key
// that a person reading pack_meta can see and the endpoint cannot. Nothing is wrong with the
// ingest; the pack is simply older than the fix, and record-pack-facts.js can repair it without
// touching 34,424 rows.
const OSM_PLACES_IN_260101 = {
  LOC: {
    vintage: "2026-01-01",
    vintage_source:
      "read: osmosis_replication_timestamp in the header of western-zone-260101.osm.pbf, "
      + "cross-checked against this entry by ingest-osm-places.js",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "Same reasoning as the South African locality layer: OpenStreetMap is edited daily, so a "
      + "newer extract always exists and nothing proclaims a locality. The id seed contains the "
      + "vintage, so a new extract means new ids and a crosswalk rather than an update in place.",
  },
};

// Singapore's cells, from URA's Master Plan. DISCRETE EDITIONS, which is the whole reason this
// pack can be honest about identity where the India pack had to be careful.
//
// The ABDB and an OpenStreetMap extract are both continuous publications: a newer one always
// exists, so neither carries a supersession date and both say so. A Master Plan is not. URA
// publishes 2008, 2014, 2019 as named editions, and a new edition is an event rather than a drift.
// So `superseded_by` names the next edition as a thing that will exist and `superseded_from` stays
// null, because URA proclaims no morning on which the 2019 plan stops describing the division of
// the country -- the previous editions are still published alongside it.
//
// AND THE EDITION IS IN THE ID SEED, which is what makes the null safe here. A new Master Plan
// means new ids and a crosswalk rather than an update in place, so a host pinned to this
// generation keeps the cells it knows and is never silently handed a 2025 subzone under a 2019 id.
// `SUBZONE_C` is PLN_AREA_C + "SZ" + the two-digit subzone number for all 332 rows, so it is a
// positional label and not an identifier; see docs/DESIGN-sg-pack.md.
const URA_MP_2019 = {
  vintage: "2019",
  vintage_source:
    "read: dataset d_8594ae9ff96d0c708bc2af633048edfb, \"Master Plan 2019 Subzone Boundary "
    + "(No Sea)\", Urban Redevelopment Authority via data.gov.sg; coverageStart 2021-09-10, "
    + "lastUpdatedAt 2025-12-03",
  superseded_by:
    "SUPERSEDED BY THE MASTER PLAN 2025 SUBZONE BOUNDARY (NO SEA), dataset "
    + "d_704b5fbe9ee060fee8c73287ea023668, published by URA through data.gov.sg on 11 December "
    + "2026. This entry said the opposite until 28 December 2026 -- \"Master Plan 2025 exists and "
    + "publishes no subzone boundary, so for THIS layer 2019 is not superseded\" -- and it carried "
    + "its own test: this layer is superseded on the day a 2025 subzone dataset exists to read. "
    + "That day was 11 December and nothing here went back to look for seventeen days. The file "
    + "was read on 28 December 2026: 3,339,013 bytes, sha256 b5cab26d72d4..., 332 subzones in 55 "
    + "planning areas and 5 regions, EPSG:4326 with no crs declared, the same attribute names this "
    + "ingest reads. MP2025's planning-area and region layers still do not supersede anything "
    + "here, because this pack derives those two tiers from the subzone file rather than reading "
    + "them.",
  // THE GAZETTE DATE, READ FROM URA'S OWN CIRCULAR AND NOT INFERRED FROM THE CATALOGUE. Circular
  // URA/PB/2025/12-PPG, "GAZETTE OF MASTER PLAN 2025", dated 1 December 2025 and signed by the
  // Group Director (Physical Planning) for the Chief Executive Officer: "The Master Plan 2025 is
  // officially gazetted on 01 December 2025", Effective Date "With immediate effect". Read from
  // ura.gov.sg/guidelines/circulars/ppg25-12/ on 28 December 2026. It agrees with the
  // `coverageStart 2025-12-01` on the 2025 dataset, which is what this file had until then -- and
  // a catalogue field we interpreted as a gazette date was an inference stated as a fact. The
  // difference between the two is the difference this file's header is about, so the circular is
  // cited and the catalogue is the corroboration rather than the source.
  //
  // WHY A DATE BELONGS HERE AT ALL, when the OSM locality tier deliberately has none. "In force"
  // is a real idea for this layer: the Master Plan is the statutory land use plan under the
  // Planning Act, gazetted, and the subzone division is the division OF that plan. When MP2025
  // was gazetted the 2019 division stopped being the division in force. That puts this layer with
  // the MDB wards, not with the localities -- and the ward entry above writes its supersession
  // off a proclamation in exactly the same way. URA calling the boundaries indicative is a
  // caveat about where a line falls, not about which plan governs.
  //
  // WHAT IT DOES TO WHAT A HOST SEES, STATED PLAINLY BECAUSE IT IS NOT SMALL. `current` is
  // computed per request as `!(superseded_from <= today)`, so every ADM1/MP/SP entry of
  // `sg-mp-2019` now answers `current: false` -- on the DEFAULT Singapore generation, to every
  // host that asks. That is true and has been true since 1 December 2025: this layer has not
  // described the plan in force for thirteen months, including every month in which this file
  // asserted 2019 was the newest edition and the API served `current: true`. The date does not
  // create that; it stops concealing it. The remedy is to finish the `sg-mp-2025` pack and move
  // the default, not to leave this null.
  superseded_from: "2025-12-01",
  note:
    "URA calls these boundaries indicative and notes that planning boundaries may not coincide "
    + "with existing developments for some areas. 2019 WAS THE NEWEST SUBZONE EDITION PUBLISHED "
    + "UNTIL 11 DECEMBER 2026, and the measurement behind that sentence is kept below because its "
    + "date is what makes it readable: it was true when measured and stopped being true nine days "
    + "later. The 2025 subzone layer is dataset d_704b5fbe9ee060fee8c73287ea023668, read on "
    + "28 December 2026, and Changi Bay -- the 9.66 km2 of the gap recorded below -- is a single "
    + "subzone of 11.63 km2 in it against 1.97 km2 here, which is the difference arriving in the "
    + "data rather than being argued about. AS MEASURED ON 2 DECEMBER 2026: "
    + "measured 2 December 2026 against the custodian's own catalogue rather than inferred from a "
    + "search: all 5,611 datasets were read from api-production.data.gov.sg/v2, and the subzone "
    + "boundary editions are 1998, 2008, 2014 and 2019. Master Plan 2025 is real -- 54 datasets, "
    + "including Planning Area Boundary (No Sea) and Region Boundary (No Sea) -- and it publishes "
    + "no subzone layer. CONFIRMED BY THE PUBLISHER ON 3 DECEMBER 2026, in answer to a dataset "
    + "request we lodged: the data.gov.sg team replied that the latest subzone layer THEY CAN SEE "
    + "is the Master Plan 2019 Subzone Boundary (No Sea), the one this pack uses. Read that hedge "
    + "as written -- it is the catalogue team speaking for the catalogue, not the Urban "
    + "Redevelopment Authority speaking for its own plans, and they referred the rest to URA. "
    + "ANSWERED BY URA ITSELF ON 8 DECEMBER 2026, which is what this sentence said was still "
    + "open: a Master Plan 2025 subzone boundary IS planned -- URA's Physical Planning group are "
    + "working with the data.gov.sg team to publish it and asked us to check back in one to two "
    + "weeks. So the subzone division IS reissued, and 2019 is the newest PUBLISHED edition "
    + "rather than the current division by design. Until that file exists this layer is what "
    + "Singapore has, hole included. "
    + "This note said a 2025 edition \"appeared in a search result and could "
    + "not be confirmed\" until that measurement; the uncertainty was real and is now resolved in "
    + "both directions. The Singapore Open Data Licence also permits the agency to issue new "
    + "versions of the licence itself, with continued use counting as acceptance, so the licence "
    + "version is recorded beside the data. WHAT THIS COSTS, measured the same day: MP2025's 55 "
    + "planning areas carry the identical codes, names and region assignments as the 55 this pack "
    + "dissolves from its 2019 subzones, and the median boundary moved 0.00%, but 12.13 km2 of the "
    + "land MP2025 delineates is covered by no 2019 subzone -- 1.52% of its 796.9 km2, at Changi "
    + "Bay 9.66, Changi 1.89, Western Islands 0.37 and Pasir Ris 0.16, which is reclamation. A "
    + "coordinate in it resolves to no cell. Measured as ST_Difference of MP2025's planning areas "
    + "(d_2cc750190544007400b2cfd5d7f53209) against ST_Union of this generation's subzones, on "
    + "::geography; like-for-like between two no-sea editions, and not a claim that the difference "
    + "is all dry land. "
    + "IT CANNOT BE RECOMPUTED AGAINST MP2025'S OWN SUBZONES, established 29 December 2026 when "
    + "the attempt was made. d_2cc750190544007400b2cfd5d7f53209 is URA's SEPARATE planning-area "
    + "dataset; that id occurs nowhere else in this tree because we do not load it. The sg-mp-2025 "
    + "pack reads BOTH its subzones and its planning areas from one file, "
    + "d_704b5fbe9ee060fee8c73287ea023668, dissolving the planning areas from the subzones in it -- "
    + "so differencing those two is a self-comparison. Run on the dev stack, whose MP2025 layers "
    + "name the same source dataset production serves, it returns a MultiPolygon of 8.5e-06 m2 of "
    + "boundary slivers against totals agreeing to 3e-05 m2 (796,900,577.6637115 against "
    + "796,900,577.6637429), which is what dissolving guarantees and not a finding about coverage. "
    + "Serving that zero would read as no gap against MP2025's planning areas while meaning the "
    + "subzones agree with themselves, so cells_uncovered is null on sg-mp-2025 rather than 0. "
    + "BOTH NAIVE READINGS OF THAT RESULT MISLEAD, in opposite directions: ST_IsEmpty reports that "
    + "a difference exists, and rounding to six decimals reports exactly zero. The like-for-like "
    + "successor to the 12.13 km2 figure needs d_2cc750190544007400b2cfd5d7f53209 loaded.",
  // THE MEASUREMENT LIVES IN THE NOTE BECAUSE NOTHING ELSE HERE SURVIVES. packVintagesFor()
  // projects every entry onto six keys -- vintage, vintage_source, superseded_by, superseded_from,
  // supersession_note, supersession_source -- and silently drops the rest. Five
  // `cells_uncovered_vs_mp2025_*` keys were added here on 2 December 2026 and were thrown away on
  // the way out, while the commit that added them recorded that they reached `pack_meta`. They did
  // not. Found by generating the payload from this module instead of trusting the claim.
  //
  // A FIELD THAT CANNOT ARRIVE IS WORSE THAN NO FIELD, because it reads in the source as though
  // the fact is carried. If a seventh key is ever genuinely needed here, add it to the projection
  // in packVintagesFor and to this comment, in that order.
  source: "https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view",
};

// Singapore's locality tier, from the extract that also produced its streets and its buildings.
//
// ADDED 1 December 2026, and it was MISSING RATHER THAN DECIDED. The Singapore branch below said
// LOC was "deliberately absent" because, when that was written, Singapore had no locality tier.
// It has 1,227 of them, loaded the same day, and ingest-osm-places.js writes a `vintages` block
// only where this file curates one -- so the layer recorded a top-level `vintage` of 2026-11-29
// and published nothing, because /v1/places/layers reads `sources[layer].vintages[<adm>]`. Found
// by scripts/export-localities.sh, which refuses to build a transfer for a tier with no curated
// vintage; it is the one tool that looks at this from the outside.
const OSM_PLACES_SG_261129 = {
  LOC: {
    vintage: "2026-11-29",
    vintage_source:
      "read: osmosis_replication_timestamp in the header of "
      + "malaysia-singapore-brunei-latest.osm.pbf, sha256 dcdb92af\u2026, cross-checked against "
      + "this entry by ingest-osm-places.js",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "The SAME extract as this generation's streets and building footprints, so one download "
      + "produced all three OSM-derived layers and they cannot disagree about what OpenStreetMap "
      + "said that day. It is a REGIONAL extract -- Malaysia, Singapore and Brunei in one file -- "
      + "which is why a Malaysian pack would reuse it rather than download its own.",
  },
};

// Singapore's GeoNames snapshot. Missing for the same reason and found at the same time: the ZA
// pack curates GEONAMES_ZA_260921 and the SG pack curated nothing, so its GN level published a
// blank vintage for 387 cells that each carry one.
const GEONAMES_SG_261130 = {
  GN: {
    vintage: "2026-11-30",
    vintage_source:
      "asserted: the date the reference build downloaded "
      + "https://download.geonames.org/export/dump/SG.zip, 2026-11-30T17:41:51Z. GeoNames "
      + "regenerates its country files daily and stamps no version in them, so this is when a "
      + "snapshot was taken and not a date GeoNames published -- accurate to about a day. THE "
      + "FILE THIS DEPLOYMENT LOADED is identified by pack_meta.points_geonames.zip_sha256, "
      + "recorded by its own ingest; no constant here can name it, because every deployment "
      + "downloads its own copy on its own day",
    superseded_by: "a newer GeoNames daily dump, which exists continuously",
    superseded_from: null,
    note:
      "A daily snapshot of a continuously-edited gazetteer, the same arrangement as the South "
      + "African GeoNames layer. 387 populated places, which is what a city-state yields.",
  },
};

// THE UNITED STATES STREETS EXTRACT, 23 December 2026. Pinned on the run that built it rather
// than retrofitted, which is what ZA's two entries above could not be and what ZW's was.
//
// THE PIN IS WORTH MORE HERE THAN ANYWHERE ELSE IN THIS FILE, because of what this extract costs
// to fetch and to process: 12.3 GB of pbf, 40.6 million ways, and a build that ran 6 h 23 min end
// to end on a workstation. Geofabrik keeps dated extracts and expires them; `us-latest.osm.pbf`
// would have been the easy URL and is the one that cost `mdb-zaf-2020` its reproducibility
// forever. A re-ingest that silently picked up a different week of OpenStreetMap would move the
// meaning of a layer a host is already reading, and the guard in ingest-streets.js compares this
// pin against the pbf header and REFUSES rather than warning.
//
// THE BOUNDARIES AND THE STREETS ARE DELIBERATELY DIFFERENT VINTAGES, and this is the first pack
// where that gap is wide enough to matter on a screen. TIGER/Line is vintage 2026 at all three
// held levels, read from the shapefiles' own ISO 19115 title; the streets are 2026-12-20. Nothing
// in this pack says they were drawn on the same day, and the note below says so rather than
// leaving a host to assume a single national snapshot.
// A FIGURE HERE WAS WRONG FOR A DAY AND THE WAY IT WAS WRONG IS WORTH MORE THAN THE FIGURE.
// This note said "7,326,330 km of road". Two faults in six words. It was the named-street total,
// not the road total, and the two differ by nearly half; and it was a floating-point sum of a
// `real` column, which is not a measurement but a sample of one. `streets.length_m`,
// `area_stats.road_km` and `area_stats.named_road_km` are all `real`. Once a running sum passes
// seven billion metres the gap between representable values exceeds a short street, so a 200 m
// road adds nothing and the answer depends on the order the planner happened to add things in.
// Measured on 23 December 2026: exact 7,405,128; floating point returned 7,401,509, then
// 7,401,471, then 7,401,308, on the same rows with no nulls. The published figure sat 78,798
// below the truth because a single-accumulator sequential sum loses more than parallel partials.
//
// PER CELL NOTHING IS WRONG. `real` is ample for one area's road length. The fault is aggregation,
// and a host summing a road measure across 84,143 cells meets the same wall, which is why the note
// now says so in the text a host reads rather than only in a comment they never see.
//
// WHAT CAUGHT IT was two figures disagreeing by a factor of nearly two -- 13.7 million against
// 7.3 million -- and the reconciliation finding they were different measures AND that one of them
// was unreliable. No check compares a published figure against the database it describes, and
// none is added here: the honest fix was to stop publishing a number that cannot be reproduced,
// and where one is published, to say how it was summed.
const OSM_STREETS_US_261220 = {
  ST: {
    vintage: "2026-12-20",
    vintage_source:
      "read: osmosis_replication_timestamp 2026-12-20T21:21:20Z recorded by ingest-streets.js "
      + "from the header of us-261220.osm.pbf, sha256 4411c0a7\u2026, 12,341,389,968 bytes",
    superseded_by: "a newer OpenStreetMap extract, which exists continuously",
    superseded_from: null,
    note:
      "7,309,828 named streets over 84,102 of the pack's 84,415 tracts, 7,405,128 km of named "
      + "street and 13,731,269 km of road including the unnamed. Both totals are summed in "
      + "arbitrary precision: the measures are stored as `real`, so a floating-point sum of "
      + "either is low by about one per cent and is not reproducible run to run. "
      + "Built from 40,612,264 ways, every one of which was kept: 7,700,742 pieces were merged "
      + "and 390,914 of them pruned as stubs shorter than 25 m belonging to a longer street of "
      + "the same name, which is 5.1% of the pieces and no whole street. 26,330 ways fell "
      + "outside every tract -- territories and waters this pack holds no cell for, not gaps "
      + "inside one. A DIFFERENT vintage from this generation's boundaries, which are TIGER/Line "
      + "2026: a host rendering a street beside a tract outline is rendering two dates.",
  },
};

// Singapore's cells as Master Plan 2025 subzones, loaded 28 December 2026 -- the edition the 2019
// entry above spent a month waiting for. A NEW GENERATION BESIDE 2019 AND NOT OVER IT, which is the
// design this pack was built on: the edition is in the id seed, so a 2025 subzone can never arrive
// under a 2019 id, and a host pinned to sg-mp-2019 keeps every cell it knows.
//
// WHAT superseded_from IS NOT, and the decision nobody has taken. It stays null here for the reason
// the 2019 entry gives -- URA proclaims no morning on which a published plan stops describing the
// division, and the earlier editions stay published alongside it -- so `current` is true for BOTH
// generations. There is an argument the other way: the Master Plan 2025 is gazetted from
// 2025-12-01, which is the dataset's own coverageStart, and a gazette date is exactly the kind of
// dated change `superseded_from` exists for. Setting it would flip `current` to false on every
// sg-mp-2019 layer, which is a change a host branches on, so it is left for Daniel rather than
// taken quietly here. The contract's own words: `superseded_by` without `superseded_from` means a
// newer vintage exists upstream and nothing more.
const URA_MP_2025 = {
  vintage: "2025",
  vintage_source:
    "read: dataset d_704b5fbe9ee060fee8c73287ea023668, \"Master Plan 2025 Subzone Boundary "
    + "(No Sea)\", Urban Redevelopment Authority via data.gov.sg; published 11 December 2026, "
    + "coverage from 2025-12-01, the gazette date of the Master Plan 2025. Downloaded "
    + "28 December 2026 through the catalogue's own poll-download API: 3,339,013 bytes, sha256 "
    + "b5cab26d72d49278a538f99f724099c74b91d327d6b6b7317a85bd5ae02b50cf -- the byte count URA's "
    + "catalogue reported on 26 December, so the file read is the file advertised.",
  superseded_by:
    "No later subzone edition exists. URA publishes named editions -- 1998, 2008, 2014, 2019, "
    + "2025 -- and a new edition is an event rather than a drift, so this layer is superseded on "
    + "the day a later subzone dataset exists to read, and not on the day one is announced. That "
    + "test is written here deliberately: the 2019 entry carried the same sentence, passed it on "
    + "11 December 2026, and nothing noticed until a letter to the custodian was being checked.",
  // THE SAME GAZETTE DATE FROM THE SAME CIRCULAR IS THE OTHER HALF OF THIS SWAP, AND THIS FILE
  // CANNOT SAY IT. The 2019 entry's `superseded_from` and this layer's start are one fact read
  // once: MP2025 was gazetted on 1 December 2025 with immediate effect, so that is the day the
  // 2019 division stopped being in force and this one started. `effective_from: "2025-12-01"` was
  // written here on 28 December 2026 and taken out again the same hour, because `packVintagesFor`
  // below whitelists six keys and `effective_from` is not one of them -- the only `effective_from`
  // the API serves is written by ingest-mdb-wards.js, read per feature out of the MDB's own
  // delimitation dates. A curated entry can therefore say when its layer STOPPED describing what
  // is in force and not when it STARTED, which is asymmetric and is a gap rather than a decision.
  // Leaving the key here would have been a fact recorded where its only reader cannot see it --
  // the defect this file's vintage_source comment describes, committed in the file that describes
  // it. Widening the shape is a separate change with its own example-coverage consequences, so
  // the date stays in vintage_source prose above until that is decided.
  superseded_from: null,
  note:
    "URA calls these boundaries indicative and notes that planning boundaries may not coincide "
    + "with existing developments for some areas, which is unchanged from 2019 and is the "
    + "custodian's own characterisation rather than a hedge of ours. STRUCTURE MEASURED FROM THE "
    + "FILE on 28 December 2026, not inferred: 332 subzones, 55 planning areas, 5 regions -- the "
    + "same counts as 2019, so the division is stable in count while boundaries moved -- and "
    + "796.90 km2 of land by the sum of the file's own SHAPE.AREA, which is the denominator the "
    + "0.37.0 coverage figure used for MP2025's planning areas. The two MP2025 layers therefore "
    + "agree on total land, which is what they must do if subzones partition planning areas. "
    + "WHAT MOVED: Changi Bay is one subzone of 11.63 km2 against 1.97 km2 in the 2019 edition, "
    + "+9.66 km2, which is exactly the Changi Bay figure in the cells_uncovered measurement "
    + "recorded on the 2019 entry -- so the gap this pack reported against MP2025's planning "
    + "areas is the 2019-to-2025 difference, and loading this edition closes it rather than "
    + "measuring it again. The Singapore Open Data Licence permits the agency to issue new "
    + "versions of the licence itself, with continued use counting as acceptance, so the licence "
    + "version is recorded beside the data as it is for 2019.",
};

const SUPERSESSIONS = {
  SG: {
    "sg-mp-2019": {
      // Three official levels, all filled from one file. ADM2, ADM3 and ADM4 are deliberately
      // absent: Singapore has no district or sub-district tier in the Master Plan hierarchy, and a
      // vintage is a claim about data held here -- writing one for an empty level is how a level
      // comes to read as present because its metadata does.
      //
      // LOC WAS IN THAT LIST UNTIL 1 DECEMBER 2026 AND SHOULD NOT HAVE BEEN. The sentence was
      // true when written and stopped being true the same day, when 1,227 localities were loaded
      // from the regional extract. An "absent by design" note is the hardest kind of staleness to
      // notice, because it reads as a decision rather than as a gap.
      //
      // ST is still absent and that IS by design: ingest-streets.js reads the ST vintage out of
      // the pbf header and writes it itself, so this file pins nothing for a layer whose source
      // moves daily -- see the comment on OSM_STREETS_261019 and the guard in that ingest.
      polygons_ura_mp: {
        ADM1: { ...URA_MP_2019 },
        MP: { ...URA_MP_2019 },
        SP: { ...URA_MP_2019 },
      },
      places_osm: OSM_PLACES_SG_261129,
      points_geonames: GEONAMES_SG_261130,
    },

    // THE SAME THREE OFFICIAL LEVELS FROM ONE FILE, and nothing else. places_osm and
    // points_geonames are deliberately absent rather than copied from the 2019 entry: this
    // generation holds no localities and no GeoNames points until those ingests are run against
    // it, and a vintage is a claim about data held HERE. Copying them across would be the exact
    // defect the 2019 entry's own comment describes -- a level that reads as present because its
    // metadata does.
    "sg-mp-2025": {
      polygons_ura_mp: {
        ADM1: { ...URA_MP_2025 },
        MP: { ...URA_MP_2025 },
        SP: { ...URA_MP_2025 },
      },
      // THE SAME TWO SNAPSHOTS AS THE 2019 GENERATION, AND THE SAME CONSTANTS, NOT COPIES OF
      // THEM. One regional extract of 29 November 2026 and one GeoNames dump of 30 November 2026
      // are the data this machine holds; what differs between the generations is which cell each
      // point falls in, which is a property of the boundaries and not of the snapshot. Pointing
      // both generations at one constant is the only arrangement in which they cannot come to
      // disagree about what OpenStreetMap said that day -- and this file's most repeated defect
      // is two copies of one fact.
      //
      // IT ALSO MEANS THE IDS ARE THE SAME IN BOTH GENERATIONS, which is correct and is worth
      // stating because it looks like a collision. `fascia-loc:<vintage>:<type>/<osm_id>` seeds
      // on the extract date, so a locality carries one id across both; every table here is keyed
      // by (..., generation), so the 2025 rows sit beside the 2019 rows rather than over them.
      // Checked against schema.sql before the first load rather than discovered by a constraint
      // violation: areas is PRIMARY KEY (area_id, generation), geonames (geoname_id, generation),
      // streets (street_id, generation), buildings (building_id, generation, country).
      //
      // ST AND THE BUILDING COUNTS ARE STILL ABSENT HERE, on the 2019 entry's reasoning and not
      // by omission: ingest-streets.js reads the ST vintage out of the pbf header and writes it
      // itself, so pinning it in this file would be the second copy that comment warns about.
      places_osm: OSM_PLACES_SG_261129,
      points_geonames: GEONAMES_SG_261130,
    },
  },

  IN: {
    "in-abdb-2025": {
      // One curated object applied to the four levels the ABDB actually fills. ADM4, MP, GN and
      // ST are deliberately absent: this pack holds no cell at those levels, and a vintage is a
      // claim about data held here. Writing one for an empty level would be the mirror of the
      // defect being fixed -- a level that reads as present because its metadata does.
      polygons_soi_abdb: {
        ADM1: { ...SOI_ABDB_2025 },
        ADM2: { ...SOI_ABDB_2025 },
        ADM3: { ...SOI_ABDB_2025 },
        SP: { ...SOI_ABDB_2025 },
      },
      places_osm: OSM_PLACES_IN_260101,
    },
  },
  // ZIMBABWE, and only the streets layer. `polygons_adm` is deliberately absent: its year is
  // read from the custodian's own `valid_on` by ingest-cod.js, and no redelimitation has been
  // read here, so a curated supersession would be a guess wearing a fact's clothes. This entry
  // exists for the other reason a vintage is curated -- ingest-streets.js compares the pin
  // against the timestamp it reads from the pbf header and REFUSES on disagreement, so a
  // re-ingest cannot move a live layer's meaning while /v1/places/layers reports the old date.
  ZW: {
    "zimstat-zwe-2018": {
      lines_streets: OSM_STREETS_ZW_261201,
      places_osm: OSM_PLACES_ZW_261201,
    },
  },
  ZA: {
    "mdb-zaf-2020": {
      polygons_adm: MDB_2020,
      lines_streets: OSM_STREETS_LATEST_260921,
      points_geonames: GEONAMES_ZA_260921,
      places_census: {
        MP: { ...CENSUS_2011, note: "Census 2022 supplied to us on 2026-09-29. This generation has not cut over." },
        SP: {
          ...CENSUS_2011,
          note:
            // NO POINTER TO A FILE ONLY WE CAN OPEN. Until 3 December 2026 this note ended with
            // a pointer to one of our host files -- naming the host and a path into our own
            // repository, in a field copied verbatim into pack_meta and into this published
            // method. It had been public here since the method was first pushed.
            //
            // THE HOST'S NAME IS NOT REPEATED IN THIS COMMENT, and the first attempt at it did
            // repeat it, quoting the removed line in full. A comment that records the removal of
            // a name by restating the name leaves the file exactly as exposed as before. What
            // happened is the useful part; who it was is ours. scripts/check-pack-vintages.js
            // fails the build on the next one.
            "24,743 sub-places against 22,196, supplied to us on 2026-09-29. This generation " +
            "has not cut over.",
        },
      },
    },
    "stats-sa-2022": {
      polygons_adm: MDB_2020,
      lines_streets: OSM_STREETS_261019,
      points_geonames: GEONAMES_ZA_260921,
      places_census: {
        MP: { ...CENSUS_2022, note: "13,728 main places, of which 13,698 carry a distinct mp_code." },
        SP: { ...CENSUS_2022, note: "24,743 sub-places, every one with a distinct sp_code." },
      },
      // Added 29 October 2026, the day the tier went live, because `/v1/places/layers` showed a
      // `LOC` row with no vintage while every locality cell carried `codes.vintage: 2026-10-19`.
      // The ingest had recorded the extract date as a loose `vintage` key in the layer's
      // provenance, and the endpoint that publishes vintages reads `sources[layer].vintages[adm]`
      // -- so the fact was in the pack, in a shape the one reader of it could not see. A host
      // asking what a tier means reads that endpoint, and got a blank.
      places_osm: OSM_PLACES_261019,
    },
  },
  // THE UNITED STATES, and only the streets layer. The three TIGER/Line levels are deliberately
  // absent for the reason `polygons_adm` is absent under ZW and IN: ingest-osm-places.js aside,
  // the tiger ingest READS its year from the ISO 19115 metadata title of the shapefiles and
  // writes it, so curating 2026 here would assert a year that is already a read fact and let the
  // two disagree with nothing to catch it. docs/DESIGN-us-pack.md records that as an exemption
  // naming this pack rather than as a gap. `lines_streets` is the opposite case: its source moves
  // continuously, so the pin is the only thing standing between a re-ingest and a silent change
  // of meaning.
  US: {
    "census-tiger-2026": {
      lines_streets: OSM_STREETS_US_261220,
    },
  },
};

// The curated part for one layer of one generation, or null. `adm` is the level code, because
// that is what is comparable across countries; `kind` is the local word for it.
function supersessionFor(country, generation, layerKey, adm) {
  const byGen = SUPERSESSIONS[String(country || "").toUpperCase()] || {};
  return (((byGen[generation] || {})[layerKey]) || {})[adm] || null;
}

// Every level this file records for one layer of one generation, for the jobs that write a
// whole layer's vintages at once.
function vintagesFor(country, generation, layerKey) {
  const byGen = SUPERSESSIONS[String(country || "").toUpperCase()] || {};
  return ((byGen[generation] || {})[layerKey]) || {};
}

// THE SHAPE pack_meta STORES, built in one place. This was `buildVintages()` inside
// record-pack-facts.js until 4 November 2026, when ingest-soi.js needed the same object for a
// fresh load -- and a second copy of a shape is how `source` came to be spelt two ways in the
// OpenStreetMap credit, and how the `vintage_source` guard came to sit in front of one writer
// while two others went round it. The curated entries above use `note` and `source` because they
// are written for a person editing this file; what pack_meta holds is `supersession_note` and
// `supersession_source`, because a reader of the pack needs to know which of several notes it is.
// One translation, here, rather than one per caller.
//
// THROWS rather than returning something incomplete. A level with no `vintage` or no
// `vintage_source` is the defect this whole mechanism exists to stop: an omitted vintage reads as
// "this layer has none", which is a different and false statement from "nobody wrote it down".
function packVintagesFor(country, generation, layerKey) {
  const curated = vintagesFor(country, generation, layerKey);
  const out = {};
  for (const [adm, info] of Object.entries(curated)) {
    if (!info || !info.vintage || !info.vintage_source) {
      throw new Error(
        `${country}/${generation} ${layerKey}/${adm} has no vintage or no vintage_source in `
        + "vintages.js. A vintage with no provenance is the thing this mechanism exists to stop.",
      );
    }
    out[adm] = {
      vintage: info.vintage,
      vintage_source: info.vintage_source,
      superseded_by: info.superseded_by || null,
      superseded_from: info.superseded_from || null,
      supersession_note: info.note || null,
      ...(info.source ? { supersession_source: info.source } : {}),
    };
  }
  return out;
}

module.exports = { SUPERSESSIONS, supersessionFor, vintagesFor, packVintagesFor };
