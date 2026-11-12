#!/usr/bin/env tsx
/**
 * check:data - every .json file in src/data/ must be in the manifest and satisfy its schema.
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { MANIFEST } from '../../src/data/manifest.js';

const DIR = 'src/data';
if (!existsSync(DIR)) {
  console.error(`✗ check:data - ${DIR} does not exist.`);
  process.exit(1);
}
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
if (files.length === 0) {
  console.error(`✗ check:data - no .json files in ${DIR}.`);
  process.exit(1);
}

let failed = false;
for (const file of files) {
  const schema = MANIFEST[file];
  if (!schema) {
    console.error(`✗ ${file} - not in src/data/manifest.ts. Add it with a schema.`);
    failed = true;
    continue;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
  } catch (err) {
    console.error(`✗ ${file} - invalid JSON: ${(err as Error).message}`);
    failed = true;
    continue;
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    console.error(`✗ ${file} - ${result.error.issues.length} validation issue(s):`);
    for (const issue of result.error.issues.slice(0, 10)) {
      console.error(`    [${issue.path.join('.')}] ${issue.message}`);
    }
    failed = true;
    continue;
  }
  if (Array.isArray(parsed)) {
    const rows = parsed as { lat?: number; lng?: number; status?: string }[];
    console.log(`✓ ${file} - ${rows.length} records`);
    const lats = rows.map((r) => r.lat!).filter((x) => x != null);
    const lngs = rows.map((r) => r.lng!).filter((x) => x != null);
    if (lats.length) {
      console.log(
        `    bounds  lat ${Math.min(...lats).toFixed(4)} … ${Math.max(...lats).toFixed(4)}` +
          `  lng ${Math.min(...lngs).toFixed(4)} … ${Math.max(...lngs).toFixed(4)}`,
      );
    }
    const byStatus: Record<string, number> = {};
    for (const r of rows) if (r.status) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (Object.keys(byStatus).length)
      console.log(`    status  ${Object.entries(byStatus).map(([k, v]) => `${k}=${v}`).join('  ')}`);
  } else {
    console.log(`✓ ${file} - keys: ${Object.keys(parsed as object).join(', ')}`);
  }
}
process.exit(failed ? 1 : 0);
