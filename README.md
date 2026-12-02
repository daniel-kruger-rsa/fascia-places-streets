# Fascia Places — OpenStreetMap methods

How the OpenStreetMap-derived layers of Fascia Places are made. Four so far:

- **[Streets](#streets--named-street-pieces-per-sub-place)** — named street pieces, one row per street per sub-place.
- **[Localities](#localities--the-loc-tier)** — the `LOC` tier: named places that no official layer draws.
- **[Building counts](#building-counts--counts_buildings-where-the-footprints-are-osms)** — one integer per cell, where a pack's footprints come from OSM rather than from Google.
- **[Coverage](#coverage--what-a-pack-can-and-cannot-answer)** — ratios describing what a country's data supports, counted from the extract and not stored.

**The last two were added here on 2 December 2026 and should have been here sooner.** They are
entry points, required by no other file, so the checker that holds this repository to the private
one could not see that they were missing — it follows `require("./x")` from the files it already
knows about. `coverage` had been served for South Africa since 21 October 2026. The method of a
layer that is being served belongs here before it is served, not six weeks after.

Fascia Places is a geography service for community platforms. All four layers are **derivative
databases of OpenStreetMap**, licensed under the
[Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This repository
publishes the method of producing each derivative from OSM, as section 4.6 of the ODbL provides, so
anyone can rebuild them from the same public source.

**Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, available under the ODbL.
The code in this repository is MIT-licensed (see `LICENSE`); that licence covers the code only, not the data.

The repository is named for the streets method, which came first. The name is kept because packs
record it as their `method` URL, and changing it would break that reference in every generation
already built.

## Files

| File | What it is |
|---|---|
| `ingest-streets.js`, `street-name.js` | The streets method. |
| `ingest-osm-places.js`, `locality-id.js` | The localities method. |
| `ingest-buildings-osm.js` | The building-count method, for packs whose footprints come from OSM. |
| `ingest-coverage.js` | The coverage method: what a country's data can and cannot answer. |
| `attribution.js` | The credits each layer records, so the API can serve them. Included because `ingest-osm-places.js` and `ingest-buildings-osm.js` require it, and because the ODbL credit this repository exists to honour is one of the constants in it. |
| `vintages.js` | Which vintage each tier of a pack carries, and how a supersession is recorded. Required by both the streets and localities methods. |
| `db.js`, `pack-meta.js`, `schema.sql`, `package.json` | Shared plumbing: connection, provenance record, tables. |

`schema.sql` is the whole Places schema, not a trimmed copy, because a trimmed one invites the
question of what was trimmed. The tables these four methods touch are `areas`, `streets`,
`buildings`, `area_stats`, `coverage` and `pack_meta`.

**`ingest-buildings.js` is deliberately absent.** It reads Google Open Buildings, which is CC BY
4.0: that licence obliges credit and not method, and the layer it produces cites no method in its
provenance. South Africa's building counts come from there. Singapore's come from OSM, through
`ingest-buildings-osm.js`, which is why that one is here.

---

# Streets — named street pieces per sub-place

## Inputs

| Input | Where from |
|---|---|
| OpenStreetMap, South Africa | Geofabrik extract [`south-africa-latest.osm.pbf`](https://download.geofabrik.de/africa/south-africa.html) (ODbL). Each pack records the exact file it used: its sha256 and OSM replication timestamp (see *Provenance*). |
| Sub-place polygons | Statistics South Africa, Census 2011 sub-places (`Subplace.zip` in [SA-Maps](https://github.com/j-norwood-young/SA-Maps)), loaded into PostGIS as `areas` rows with `kind = 'subplace'`, `codes->>'sp_code'` = `SP_CODE`, geometry made valid (`ST_MakeValid`, polygon parts only) in EPSG:4326. |

The sub-places only decide **which sub-place a street piece belongs to**. They are not OSM data and are not part of the derivative.

## Method

`ingest-streets.js` runs these steps. Rerunning it on the same extract and the same sub-places produces the same rows and the same ids.

1. **Filter.** Keep OSM ways tagged `highway` with one of:
   `motorway, trunk, primary, secondary, tertiary, motorway_link, trunk_link, primary_link, secondary_link, tertiary_link, unclassified, residential, living_street, pedestrian, road, service, track`.
   Footways, paths, cycleways, steps, construction and proposed roads are left out.
   ```
   osmium tags-filter south-africa-latest.osm.pbf w/highway=<list above> -o highways.osm.pbf
   osmium export highways.osm.pbf -c export.json --geometry-types=linestring --add-unique-id=type_id -f geojsonseq -o streets.geojsonseq
   ```
   with `export.json` = `{"linear_tags": true, "area_tags": false, "include_tags": ["name", "highway"]}`.
2. **Named ways only.** Drop ways without a `name`, or whose name normalises to nothing.
3. **Normalise names** (`street-name.js`): strip diacritics, lowercase, turn punctuation into spaces, collapse spaces,
   and expand a trailing street-type abbreviation (`rd` → `road`, `st` → `street`, `ave`/`av` → `avenue`, `dr` → `drive`,
   `cres`/`cr` → `crescent`, `ln` → `lane`, `cl` → `close`, `pl` → `place`, `hwy` → `highway`, `blvd` → `boulevard`,
   `sq` → `square`, `tce`/`ter` → `terrace`). Only the last word is expanded. `str` is left as is.
4. **Clip to sub-places.** Split each sub-place with `ST_Subdivide(geom, 255)`. Intersect every way with the parts it
   touches: a way wholly inside a part is kept as is, otherwise `ST_Intersection`, keeping line parts only.
5. **Merge.** Group the pieces by (sub-place, normalised name). Each group becomes one row:
   - `geom`: `ST_Multi(ST_LineMerge(ST_UnaryUnion(ST_CollectionExtract(ST_Collect(pieces), 2))))`
   - `name`: the most frequent original spelling in the group
   - `highway`: the most significant class present, in the order of the list in step 1
   - `osm_ids`: the distinct OSM way ids that contributed
   - `length_m`: geodesic length
   - `street_id`: `md5('fascia-st:' || sp_code || ':' || normalised_name)`, read as a UUID
6. **Prune boundary stubs.** Delete a row shorter than 25 m when a row with the same normalised name and at least
   one shared OSM way id is 25 m or longer elsewhere. That is, a street that barely crosses a sub-place boundary
   is listed only in the sub-place it runs through.

7. **Measure road length per cell**, unless `STREETS_ROAD_STATS=0`. Unnamed ways are kept through
   the clip in step 4 for this one purpose and are excluded from the merge in step 5, so they never
   become street rows. Per sub-place, `area_stats.road_km` is the geodesic length of all clipped
   road pieces and `named_road_km` is the length of those that normalise to a name. The ratio is
   what tells a host how much of a cell's road network OSM has actually named.

Ways that touch no sub-place are dropped and counted.

**`street-name.js` decides `street_id`.** Step 5 seeds the id from the normalised name, so a change
to the normalisation rules in step 3 re-mints every street id that normalises differently. Treat
any edit to that file as a change to the identity of the data, not to its presentation.

## Output

One row per street per sub-place; see `schema.sql`, table `streets`:

| Column | Meaning |
|---|---|
| `street_id`, `generation` | Key. A generation is one build of the whole Places pack. |
| `name`, `norm_name` | Display name and normalised name |
| `highway` | Representative OSM `highway` class |
| `sp_area_id` | The Fascia sub-place the piece lies in |
| `osm_ids` | Contributing OSM way ids |
| `length_m`, `geom` | Length in metres; merged MultiLineString, EPSG:4326 |

## Provenance

Each build records in `pack_meta.sources.lines_streets` the source URL, the pbf's sha256 and size, its OSM replication
timestamp, the highway list, the stub threshold, the row counts and how many cells got road statistics. That record
identifies the exact OSM input of any generation Fascia Places serves.

## Running it

Needs Node 20, `osmium-tool`, `curl`, and PostGIS 3.4 holding the sub-place layer described above.

```
npm install
DATABASE_URL=postgres://… PACK_COUNTRY=ZA PACK_GENERATION=<generation> PACK_CACHE=./cache node ingest-streets.js
```

`STREETS_PBF_URL` points at a different (e.g. dated) extract. `STREETS_ROAD_STATS=0` skips step 7,
which also stops unnamed ways being read at all.

## Corrections

Street names are corrected in OpenStreetMap itself, never in this layer. A fix made in OSM appears in the next build.

---

# Localities — the `LOC` tier

Named places that no official layer draws. An official boundary layer tiles the ground it covers,
but it does not name everything on it: a neighbourhood, a hamlet or an urban suburb often exists in
OpenStreetMap and nowhere official. The `LOC` tier carries those, marked as unofficial, hanging off
whichever official cell contains them.

**A locality is a point, not an area.** OSM names a neighbourhood without drawing it, so this layer
never answers "which cell contains this coordinate" by containment. It is searched by name.

## Inputs

| Input | Where from |
|---|---|
| OpenStreetMap, regional extract | A Geofabrik extract named on the command line, e.g. [`western-zone-260101.osm.pbf`](https://download.geofabrik.de/asia/india/) (ODbL). Dated rather than `-latest`, so a build is reproducible. Each pack records the URL, the sha256 and the OSM replication timestamp. |
| Official cells | Already loaded in PostGIS as `areas` rows of the same `generation` and `country`, with polygon geometry. For India these are Survey of India Administrative Boundary Database villages at `kind = 'subplace'`. |

The official cells decide only **which cell a locality hangs from** and **which ground is in the
pack at all**. They are not OSM data and are not part of the derivative.

## Method

`ingest-osm-places.js` runs these steps. Rerunning it on the same extract and the same official
cells produces the same rows and the same ids.

1. **Establish the vintage** from the pbf header's `osmosis_replication_timestamp`
   (`osmium fileinfo -g header.option.osmosis_replication_timestamp`). The ingest **refuses** an
   extract whose header carries no timestamp, rather than guessing a vintage — the vintage is part
   of every id it mints.
2. **Filter** to named-place features of ten `place` values:
   `city, town, village, hamlet, isolated_dwelling, suburb, quarter, neighbourhood, borough, locality`.
   ```
   osmium tags-filter <extract>.osm.pbf nwr/place=city,town,village,hamlet,isolated_dwelling,suburb,quarter,neighbourhood,borough,locality -O -o places.osm.pbf
   osmium export places.osm.pbf -c export.json --geometry-types=point,polygon --add-unique-id=type_id -f geojsonseq -O -o places.geojsonseq
   ```
   with `export.json` = `{"linear_tags": false, "area_tags": true, "include_tags": ["name", "place"]}`.
   `tags-filter` prefilters on the **key**, not the value, so features with other `place` values
   arrive here and are dropped on the way in.
3. **Named features only**, and only features whose OSM type and id osmium supplied. A feature
   whose identity cannot be read is counted and dropped rather than given a made-up id.
4. **Reduce a polygon to a point** with `ST_PointOnSurface`, not `ST_Centroid`, so the point of a
   concave or ring-shaped place is inside it.
5. **Mint the id** (`locality-id.js`) from the OSM feature, never from the name:
   ```
   fascia-loc:<vintage>:<osm_type>/<osm_id>
   ```
   shaped into a UUID v5 over the `fascia-places` namespace (sha1), the same scheme every other
   Places layer uses. **The type is in the seed** because an OSM id is unique only within its
   type — node 123, way 123 and relation 123 are three different objects, and a seed built from
   the id alone would merge them into one cell that no count or response shape would reveal.
   **The vintage is in the seed** so two vintages can sit in one database without one standing in
   for the other. Changing anything in that file changes every locality id: treat it as a new
   vintage.
6. **Resolve the parent**: the finest official cell of the same generation whose polygon contains
   the point, tried `subplace` → `subdistrict` → `municipality` → `district` → `province`. Where
   only one official level has geometry — as in India, whose other levels are geometry-free
   cells — only that level can ever match, and the rest are inert.
7. **Drop what the official layer does not cover.** A locality with no official parent that lies
   further than `PLACES_COVERAGE_SLACK_M` metres (default `2000`, `off` to disable) from *every*
   official cell with geometry is deleted and counted. A regional OSM extract covers more ground
   than one state's official layer, and without this the tier carries cells on ground the pack
   has no official data for. The ingest **refuses** when the official layer holds no geometry at
   all, rather than keeping everything and looking filtered.
8. **Mark the duplicates.** Where a locality's name matches its official parent's,
   case-insensitively and trimmed, set `codes.same_name_as_parent = true`. One place can legitimately
   carry both an official cell and an unofficial one — OSM's `village` often names the same ground as
   an official village — and this makes that visible without deciding what to do about it. A host
   should prefer the official cell where the mark is set: a government behind it and a code to store
   beats a matching name.

The localities go in the **same generation as the official cells they hang from**. A separate
generation would leave every one of them with no parent, which is why the ingest takes the
generation on the command line and refuses to assume one.

## Output

`areas` rows with `kind = 'locality'` and point geometry; see `schema.sql`:

| Column | Meaning |
|---|---|
| `area_id`, `generation`, `country` | Key. The id is seeded as in step 5. |
| `name` | The OSM `name` tag, unmodified |
| `kind` | Always `locality` |
| `codes.place` | The source's own `place` value (`village`, `suburb`, …) |
| `codes.same_name_as_parent` | Present and `true` only where step 8 set it |
| `codes.osm_type`, `codes.osm_id` | The feature behind the cell |
| `parent_ids` | The official parent from step 6; empty where the covered ground has no official cell at that point |
| `geom` | A point, EPSG:4326 |

**An empty `parent_ids` is not an error**, and after step 7 it means one thing rather than two: ground
the official layer covers, whose cities its finest level does not tile. Urban India is the case —
a municipal corporation is one official cell containing hundreds of named neighbourhoods.

## Provenance

Each build records in `pack_meta.sources.places_osm` the extract URL, its sha256, the OSM
replication timestamp, the vintage, the ten `place` values, the id seed format, this repository's
URL as `method`, the coverage rule (`coverage_slack_m`) and what it cost
(`dropped_outside_coverage`), and the ODbL credit. A pack therefore states **which rule it was
filtered by and what the rule dropped**, because a cell count alone cannot distinguish an extract
that covered one state from one that covered three.

## Running it

Needs Node 20, `osmium-tool`, `curl`, and PostGIS 3.4 holding the official layer described above
in the same generation.

```
npm install
DATABASE_URL=postgres://… PACK_COUNTRY=IN PACK_GENERATION=<generation> \
  PLACES_PBF_URL=https://download.geofabrik.de/asia/india/western-zone-260101.osm.pbf \
  PACK_CACHE=./cache node ingest-osm-places.js
```

`PLACES_COVERAGE_SLACK_M` overrides the 2 km coverage slack; `off` takes the whole extract.

## Corrections

Place names are corrected in OpenStreetMap itself, never in this layer. A fix made in OSM appears in
the next build — with a new id if the feature was deleted and redrawn rather than edited, which is
what the vintage in the seed exists to keep separable.

---

# Building counts — `counts_buildings` where the footprints are OSM's

One integer per cell: how many building structures stand inside it. **No footprint, no address and
no tag is stored** — the polygon is read, reduced to a point, used to decide which cell it falls
in, and discarded. That is the same restraint the Google method applies to Google's data, for the
same reason: a footprint is the source's to publish, not ours.

A pack whose footprints come from OSM uses this. A pack whose footprints come from Google Open
Buildings uses `ingest-buildings.js`, which is not in this repository. The two share nothing but
the word *building*: machine-detected centroids with a confidence score on one side, hand-mapped
polygons on the other, with different geometry, different licences and different failure modes.

## Inputs

- A Geofabrik extract, named by `BUILDINGS_PBF_URL`. For Singapore this is
  `malaysia-singapore-brunei-latest.osm.pbf` — **the same file the streets and localities methods
  already download**, so all three layers share one vintage and one replication timestamp and
  cannot disagree about what OpenStreetMap said that day.
- The pack's official cells: rows of `areas` with `kind = 'subplace'` in `PACK_GENERATION`.
- `osmium` and `curl` on the path. PostGIS for the spatial join.

## Method

`ingest-buildings-osm.js` runs these steps. Rerunning it on the same extract and the same cells
produces the same counts.

1. **Fetch and fingerprint.** Download to `PACK_CACHE` if not already there, then record the
   file's sha256 and the `osmosis_replication_timestamp` from its header
   (`osmium fileinfo -g header.option.osmosis_replication_timestamp`). The pack states which bytes
   it was built from, not which day it was built.

2. **Filter to buildings.**

   ```
   osmium tags-filter <extract> wa/building -O -o buildings.osm.pbf
   ```

   Ways and areas carrying the `building` key.

3. **Export polygons.**

   ```
   osmium export buildings.osm.pbf -c export.json --geometry-types=polygon \
     --add-unique-id=type_id -f geojsonseq -O -o buildings.geojsonseq
   ```

   with `export.json` = `{"attributes": {"type": false, "id": false}, "include_tags": ["building"]}`.

4. **Drop what carries the key but is not a building.** While streaming, skip
   `building=no` (an explicit negation), `building=roof` and `building=canopy` (a cover with no
   enclosure — a bus shelter, a fuel-station forecourt). Everything else that carries the key is a
   structure somebody mapped on the ground. The number skipped is reported, not silently absorbed.

5. **Reduce each polygon to a point**, `ST_PointOnSurface`, which is guaranteed to lie inside the
   polygon where a centroid is not. The polygon is then gone.

6. **Assign each point to a cell**, `ST_Contains` against the generation's sub-place geometry, and
   write one row per structure to `buildings` — its id, the cell, its area in m² and the point.
   The generation's and country's existing rows are deleted first, so a rerun replaces rather than
   doubles.

7. **Roll up to `area_stats`.** A count per cell, and an explicit `0` for cells where the join
   found nothing, so "none" and "not measured" are different values rather than the same null.

**`crowding_10m` and `building_candidates` are deliberately not computed here.** The Google method
derives them: a mean, over structures, of how many other structures sit within ten metres. In a
high-rise city that measures the spacing of towers and not the crowding of people. They stay null,
which reads as *not measured*, because that is what is true.

## What the count means

**A building is not a home, and in some countries it is nowhere near one.** Measured from Singapore
HDB Property Information on 30 November 2026: 10,817 residential blocks hold 1,179,156 dwelling
units — a mean of 109 per block, and up to 584 in one. A footprint count there counts towers, so
reading it as a household count is wrong by two orders of magnitude. The count is still true and
still useful; the pack records what it counts, in `pack_meta`, rather than leaving a reader to
assume another country's meaning.

## Provenance

`pack_meta.sources->'counts_buildings'` records the extract URL, its sha256, the replication
timestamp, the footprints read, the cells measured, `geometry_stored: "centroid only
(ST_PointOnSurface); no footprint, no address, no tag"`, the ODbL credit, and this repository as
the layer's `method`.

## Running it

```
BUILDINGS_PBF_URL=https://download.geofabrik.de/asia/malaysia-singapore-brunei-latest.osm.pbf \
  PACK_GENERATION=<generation> PACK_COUNTRY=<CC> PACK_CACHE=./cache \
  DATABASE_URL=postgres://… node ingest-buildings-osm.js
```

`PACK_GENERATION` must be the generation the official cells are in.

---

# Coverage — what a pack can and cannot answer

Five ratios per country, stored in `coverage`, so a host can size a feature from the API instead of
shipping a country list in its own code. **Nothing about an individual feature is stored: the
extract is counted, not kept**, and the intermediate files are deleted as the counting goes.

The question came from a host asking twice, deliberately, whether a building can be identified at
all — separately from whether it carries an entrance reference, a floor count or a house number.
Conflating those builds a feature that works in one country and is silently absent in another.

## Inputs

- The pack's own `area_stats` and `areas`, for the two measures that describe the pack itself.
- The OSM extract already cached by the streets method, named by `STREETS_PBF_URL`, for the three
  measures that describe OpenStreetMap's own completeness. **If it is not cached, those three are
  skipped with a warning rather than guessed**, and the two pack measures are still written.
- `osmium` on the path.

## Method

`ingest-coverage.js` writes five measures, upserted per `(country, generation, measure)`:

| measure | counted from | what it is |
|---|---|---|
| `buildings_any` | the pack | share of sub-place cells holding at least one structure |
| `crowding_10m` | the pack | median of the per-cell crowding measure, with p90 in `detail` |
| `osm_housenumber` | the extract | share of OSM buildings carrying `addr:housenumber` |
| `osm_levels` | the extract | share of OSM buildings carrying `building:levels` |
| `osm_entrance_ref` | the extract | share of OSM `entrance` nodes carrying a `ref` |

The three OSM ratios are counted by filtering and then counting what the filter kept:

```
osmium tags-filter <extract> w/building r/building -O -o buildings.osm.pbf
osmium fileinfo -e -g data.count.ways buildings.osm.pbf
```

then filtering that result again for `addr:housenumber` and for `building:levels`, and the same
pattern with `n/entrance` and `n/ref` for entrances. Each intermediate `.osm.pbf` is removed when
its count has been read.

Each measure carries a `detail` object with the numerator and denominator, so a ratio can be
checked rather than believed — `osm_entrance_ref` also carries the note that an entrance picker is
only worth building where the ratio is high.

## Provenance

`pack_meta.sources->'coverage'` records the country, the measures with their values, and
`source: "pack measures plus counts from the OSM extract (counted, not stored)"`.

## Running it

```
COVERAGE_COUNTRY=<CC> PACK_GENERATION=<generation> \
  STREETS_PBF_URL=<the extract the streets method used> \
  PACK_CACHE=./cache DATABASE_URL=postgres://… node ingest-coverage.js
```

Note `COVERAGE_COUNTRY` rather than `PACK_COUNTRY`, which the other methods take.

---

## Keeping this in step

These files are copies of `services/places-ingest/` in the (private) Fascia Places repository, which
is the source of truth. Every change to a method there is republished here **before** a generation
built with it is served.

**That rule was not kept, and this commit is the repair.** Checked on 29 October 2026 rather than
assumed: every file here had drifted from the source.

- `pack-meta.js` still took `(client, generation, key, value)` where the source had taken
  `(client, country, generation, key, value)` since a second country was added, and `schema.sql`
  still had `pack_meta` keyed on `generation` alone. So the method published here **would not run**
  against the schema it describes.
- `ingest-streets.js` had gained the road-statistics pass (step 7) and was 35 lines shorter here
  than at source, so part of what is derived from OSM was not described at all.
- `schema.sql` was a 61-line extract of a 324-line file; `db.js` was missing a function.

**What had *not* drifted, which is worth stating because we checked it specifically:**
`street-name.js` differed only in its comments — the normalisation rules are byte-identical, so no
`street_id` ever depended on an unpublished rule. The merge in step 5 changed shape but not
meaning: unnamed ways now pass through the clip to be measured and are filtered out before the
merge, where before they were filtered on the way in. **No street row and no street id published
by Fascia Places was produced by a method absent from this repository.** The gap was that the
method here was incomplete and no longer runnable, not that it was wrong about the data.

All of it is refreshed above, and the localities method is published here for the first time,
before any generation containing it is served anywhere.

The lesson worth writing down: this repository is a licence obligation, not documentation, and
nothing in the build fails when it goes stale. It has to be checked against the source rather than
remembered.
