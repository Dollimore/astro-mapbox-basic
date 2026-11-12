# Data centres: Singapore to Johor

An interactive map of data centres in Singapore and Johor, Malaysia. It answers one
question: when Singapore stopped approving new data centres in 2019, where did the
demand go? The answer is a distance. It went across the border, 20 to 40 km away.
The reasoning behind the map is in [BRIEF.md](BRIEF.md).

**Live demo:** TODO (Micky: add the live URL once deployed)

---

## What it shows

- **20 facilities**, one pin each, coloured by status (operational, under
  construction, planning, announced, decommissioned) and marked by facility type.
  Sites with several buildings collapse into one campus marker with a count.
- **A time dock** across the bottom: a year slider (1995 to 2026) and a Play button.
  Pins fade in as facilities appear, and the per-market figures count up to the
  published roll-ups for that year. The 2019 Singapore moratorium is marked on the track.
- **Capacity per market**: live MW and pipeline MW for Singapore and Johor, taken from
  published market roll-ups.
- **A detail panel** for each facility: status, capacity, operator, key events, source link.
- **Light and dark mode**, switched with a cross-fade between two stacked basemaps.
- **A phone layout** at 700 px wide and below: the dock runs across the bottom, the
  legend sits behind a button, markers scale down, the detail panel goes full screen,
  and the Mapbox attribution stays visible, lifted clear of the dock.

The data is a sample of 20 facilities (10 per market), not the full market.

## Quickstart

```bash
git clone <this repo> my-map
cd my-map
npm install
cp .env.example .env      # then add your Mapbox pk. token as PUBLIC_MAPBOX_TOKEN
npm run dev               # http://localhost:4321
```

Your token needs `http://localhost:4321` in its allowed URLs, **with the port**.
Mapbox URL restrictions default to ports 80 and 443 only, so `http://localhost`
alone will 403 every tile request and look exactly like a broken map. If you set
`PORT` in `.env`, allow that port instead.

## The data layer

```
data-source/sample-dataset.json   read-only source: singapore[], johor[], market_totals
        |  npm run data  (data-pipeline/build-data.ts)
        v
src/data/facilities.json          one record per facility, validated by the zod schema
src/data/markets.json             published roll-ups per market
```

- `src/data/schema.ts` (zod 4) is the frozen contract. `npm run check:data` validates
  both files against it.
- **Headline totals come from `markets.json` only.** Facility megawatts are never
  summed: rows overlap (campus vs building), tenants sit inside other operators'
  buildings, and many rows have blank or unverified capacity.
- Tenants are not pinned; they are listed on their host facility.
- Sources and rules: [data-pipeline/README.md](data-pipeline/README.md) and [DATA.md](DATA.md).

## The gate

`npm run ci` runs typecheck, toolchain, tokens, data, env, secrets and dist checks.
`predeploy` runs it, so `npm run deploy` cannot ship a red build. `npm run test:visual`
builds and runs the Playwright specs against the built output on three projects:
desktop (1440 x 900), a Pixel 7, and a 390 x 844 phone viewport.

## Stack

Astro 7 · React 19 islands · mapbox-gl 3 (no wrapper) · zod 4 · plain CSS custom
properties (no framework) · lefthook + gitleaks · Playwright · Cloudflare Workers
static assets via wrangler. Node pinned to 24.19.0 in `.nvmrc`.

Theme values live only in `src/theme/`. Kit components in `src/components/kit/` are
composed, never edited; map-specific behaviour, including the narrow layout, lives in
`src/components/map/`.

## Attribution

Mapbox requires visible attribution on every map. `MapRoot` enables Mapbox's
`attributionControl`. Leave it on, and check Mapbox's current terms before changing
anything about it.

## Licence

MIT.
