#!/usr/bin/env tsx
/**
 * check:data — every .json file in src/data/ must be listed in
 * src/data/manifest.ts and satisfy its schema. Unlisted files FAIL.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { MANIFEST } from '../../src/data/manifest.js';

const DIR = 'src/data';
if (!existsSync(DIR)) {
  console.error(`✗ check:data — ${DIR} does not exist.`);
  process.exit(1);
}

const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
let failed = false;

for (const file of files) {
  if (!(file in MANIFEST)) {
    console.error(`✗ ${file} — not in src/data/manifest.ts (add it with a schema, or delete it).`);
    failed = true;
  }
}
for (const file of Object.keys(MANIFEST)) {
  if (!files.includes(file)) {
    console.error(`✗ ${file} — listed in manifest but missing from ${DIR} (run npm run data).`);
    failed = true;
  }
}

for (const file of files) {
  const schema = MANIFEST[file];
  if (!schema) continue;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
  } catch (err) {
    console.error(`✗ ${file} — invalid JSON: ${(err as Error).message}`);
    failed = true;
    continue;
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    console.error(`✗ ${file} — ${result.error.issues.length} validation issue(s):`);
    for (const issue of result.error.issues.slice(0, 10)) {
      console.error(`    [${issue.path.join('.')}] ${issue.message}`);
    }
    failed = true;
    continue;
  }

  const data = result.data as unknown;
  if (Array.isArray(data)) {
    console.log(`✓ ${file} — ${data.length} records`);
    const rows = data as { lat?: number; lng?: number; status?: string }[];
    if (rows.length && rows.every((r) => typeof r.lat === 'number' && typeof r.lng === 'number')) {
      const lats = rows.map((r) => r.lat as number);
      const lngs = rows.map((r) => r.lng as number);
      console.log(
        `    bounds  lat ${Math.min(...lats).toFixed(4)} … ${Math.max(...lats).toFixed(4)}` +
          `  lng ${Math.min(...lngs).toFixed(4)} … ${Math.max(...lngs).toFixed(4)}`
      );
      const byStatus = rows.reduce<Record<string, number>>((acc, r) => {
        const k = r.status ?? 'unknown';
        acc[k] = (acc[k] ?? 0) + 1;
        return acc;
      }, {});
      console.log(`    status  ${Object.entries(byStatus).map(([k, v]) => `${k}=${v}`).join('  ')}`);
    }
  } else {
    console.log(`✓ ${file} — keys: ${Object.keys(data as object).join(', ')}`);
  }
}

if (files.length === 0) {
  console.error(`✗ check:data — no .json files in ${DIR}.`);
  failed = true;
}
process.exit(failed ? 1 : 0);
