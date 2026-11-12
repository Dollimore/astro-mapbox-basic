# Data centres in Singapore and Johor

A full-bleed Mapbox map built with Astro and React. When Singapore stopped approving new data centres in 2019, where did the demand go? Across the border to Johor, 20 to 40 km away. A map shows that, a chart would not.

**Live demo:** TODO: add the deployed URL for this map.

## What it shows

- One pin per facility, coloured by status (operational, under construction, planning, announced, decommissioned) and marked by facility type. Sites with several buildings collapse to one campus marker with a count; click it and the buildings fan out.
- A year scrubber from 1995 to 2026. Facilities fade in as they were announced, with 2019 marked.
- A dock with both markets side by side: live and pipeline megawatts, never summed. The figures move with the year and are checked against the published roll-ups.
- A detail panel per facility: capacity and its basis, provenance, location, timeline, tenants and benchmarks against the other facilities.
- Light and dark themes, and a phone layout.

## Quickstart

```bash
git clone <this repo> my-map
cd my-map
npm install
cp .env.example .env      # then add your Mapbox pk. token
npm run dev               # http://localhost:4321
```

Your token needs `http://localhost:4321` in its allowed URLs, with the port. Mapbox URL restrictions default to ports 80 and 443 only, so `http://localhost` alone will refuse every tile request and look like a broken map. gitleaks must be installed (`brew install gitleaks`) for the commit hook and `npm run ci`.

## The data layer

`data-source/sample-dataset.json` is a sample of real facilities (read-only). `npm run data` reshapes it into `src/data/facilities.json` and `src/data/markets.json`. `src/data/schema.ts` (zod 4) is the contract and `src/data/manifest.ts` lists every file `npm run check:data` validates. Headline totals come from the markets file; facility megawatts are never summed naively, and the dock falls back to the published totals on screen if the derived figures drift.

## Checks

`npm run ci` runs typecheck, toolchain, tokens, data, env, secrets and dist checks. `npm run test:visual` builds and runs the Playwright tests on desktop and phone viewports.

## Stack

Astro 7, React 19 islands, mapbox-gl 3 (no wrapper), zod 4, plain CSS custom properties, lefthook and gitleaks, Playwright, Cloudflare Workers static assets via wrangler.

## Licence

MIT. Data licence: TODO.
