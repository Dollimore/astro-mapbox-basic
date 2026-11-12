# PLAN — Singapore to Johor data centres

## The artifact
A single-page Astro site with a full-bleed Mapbox map showing 20 data centres in
Singapore and Johor, so a visitor sees where demand went after Singapore stopped
approving new data centres in 2019.

## The hero mechanic
The year scrubber, 1995 to 2026, with 2019 marked. Dragging it fades facilities in
as they were announced: Singapore fills early, then the Johor side of the border
lights up after 2019. Meanwhile the bottom dock keeps both markets' live and
pipeline capacity side by side, never summed. Click a pin and the detail panel
opens.

## Map and markers
- One pin per facility, coloured by status, marked by facility type.
- Sites with several buildings collapse to one campus marker with a count.
- Detail panel per facility: capacity and its basis, provenance, location,
  timeline, benchmarks against the other facilities, and (for hosts) the tenants
  listed inside it.

## Derivation rules
1. **Tenants are not places.** A tenant rents space inside someone else's building.
   That building's row already carries the megawatts and the coordinate. Tenants
   get no pin and no capacity; they are listed in their host's panel.
2. **Capacity counts only rows whose `record_level` is `"building"` or
   `"campus"`.**
3. **Pipeline capacity for a row is `max(ultimate, present)`**, for statuses
   `under_construction`, `planning` and `announced`.
4. **Sites group on a `campus_group` key** (operator plus street address), never on
   coordinates and never on a free-text campus name.

## Architecture decisions
- Markers are drawn to canvas and registered as Mapbox images. No DOM markers.
- Year visibility is opacity, never a data swap, so facilities can fade.
- No Mapbox feature-state anywhere.
- Two permanently mounted maps (light and dark), cross-faded for theme changes.

## Project permissions and overrides
- This project may change `src/data/schema.ts` in stage 2. The "frozen after
  Phase 0" rule in CLAUDE.md applies after that change, not before.
- This project may add components under `src/components/map/`.
- This project adds a manifest file for `check:data`.
- No new npm dependencies without asking Micky first.

## The data contract  ← THE SEAM. FROZEN AFTER STAGE 2.
- `src/data/schema.ts` contents (zod 4): TODO in stage 2. The current file is the
  boilerplate example. The new schema must describe the fields in
  `data-source/sample-dataset.json` as they actually are, including nulls, string
  numerics (latitude, longitude and `power_capacity_mw` arrive as strings), and
  the `timeline` array.
- One hand-written sample record: TODO in stage 2. `src/data/sample.json` is the
  boilerplate sample; replace it with real records from the dataset.
- Expected record count: 20 (10 Singapore, 10 Johor). This is a sample, not the
  full market.
- `check:data` manifest: TODO in stage 2. It should pin the expected counts per
  market and the reconciliation checks against `market_totals`.
- Reconciliation: the file's `market_totals` are the published roll-ups (live,
  under construction, planned, pipeline, total potential, per market). The file
  says not to sum `power_capacity_mw` across rows to reproduce them. Derived
  numbers must reconcile with them, or the map says on screen that it fell back to
  them. OPEN: `market_totals.*.source` reads "summed from the 20 rows in this
  file", which conflicts with "published roll-ups". TODO Micky to confirm which is true.
- Sources list (with URLs) + verification notes: TODO. Licence of the source data: TODO.

## The page shell
Which kit components, where. TODO in stage 2, composed from the kit per
docs/COMPONENTS.md and never modified: `HeadlineBlock` top-left, `ControlStack`
top-right, `TimePanel` bottom-left for the scrubber, `LegendCanvas` bottom-right,
`StoryCard` for click-a-feature, `HintToast` for first-use teaching. The two-market
dock is a new component under `src/components/map/`. The CounterStrip primary
number: TODO (see BRIEF.md). Status accent colours for the map canvas come from
the theme status tokens: `--status-operational`, `--status-construction`,
`--status-announced`, `--status-halted`.

## Phase assignments
Phase numbering follows docs/PHASES.md. Schema change happens in stage 2 as
recorded above. Which phases run parallel (1+2 default) and project-specific
checkpoints: TODO to confirm with Micky.

## Pre-flight checklist
- [ ] Mapbox pk token created + URL-restricted (include `:4321` for local dev)
- [ ] `wrangler.jsonc` name + compatibility_date set
- [ ] `npm run ci` green on a fresh clone
- [ ] `npm run test:sabotage` green
