# PLAN: Singapore and Johor data centres

## The artifact
A single-page Astro site: a full-bleed Mapbox map with one pin per facility, coloured by status and marked by facility type; multi-building sites collapse to one campus marker with a count.

## The hero mechanic
Drag the year scrubber from 1995 to 2026. Facilities fade in as they were announced, one after another, with 2019 marked. A dock at the bottom shows both markets side by side, live and pipeline capacity, never summed.

## The data contract
- `src/data/schema.ts` (zod 4): written in stage 2. This project is allowed to change it in stage 2; the "frozen after Phase 0" rule applies after that. (Stage numbers here are not the phase numbers in docs/PHASES.md.)
- Sample record: TODO
- Expected record count: 20 facilities plus 2 tenant rows.
- Sources: `data-source/sample-dataset.json`. Licence: TODO.

### Derivation rules
1. Tenants are not places. A tenant rents space inside someone else's building. That building's row already carries the megawatts and the coordinate. Tenants get no pin and no capacity; they are listed in their host's panel.
2. Capacity counts only rows whose record_level is "building" or "campus".
3. Pipeline capacity for a row is max(ultimate, present), for statuses under_construction, planning and announced.
4. Sites group on a campus_group key (operator plus street address), never on coordinates and never on a free-text campus name.

## Architecture decisions
- Markers are drawn to canvas and registered as Mapbox images, not DOM markers.
- Year visibility is opacity, never a data swap, so facilities can fade.
- No Mapbox feature-state anywhere.
- Two permanently mounted maps (light and dark), cross-faded for theme changes.

## Permissions for this project
- May change `src/data/schema.ts` in stage 2.
- May add components under `src/components/map/`.
- May add a manifest file for `check:data`.
- No new npm dependencies without asking.

## The page shell
Kit components composed as in docs/COMPONENTS.md. Status colours: TODO, chosen in stage 3.

## Phase assignments
TODO

## Pre-flight checklist
- [ ] Mapbox pk token created and URL-restricted (include the port)
- [ ] `wrangler.jsonc` name set
- [ ] `npm run ci` green
