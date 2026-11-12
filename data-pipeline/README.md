# data-pipeline

`npm run data` runs `build-data.ts`, which reads the source file read-only and writes
`src/data/facilities.json` and `src/data/markets.json`.

## Sources used

- `data-source/sample-dataset.json` (20 facilities: Singapore as of 2026-11-10, Johor as of 2026-11-11; published roll-ups in `market_totals`). Taken from the owner's own facility database.

No URLs were fetched.

## Rules

- Headline totals come from `market_totals` only. Facility megawatts are never summed.
- Tenants (`record_level` or `facility_type` of `tenant`) get `pinned: false` and are listed on the host with the same normalised address.
- Rows whose market looks wrong for their coordinates log a warning and are left as is.
