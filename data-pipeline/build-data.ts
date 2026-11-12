#!/usr/bin/env tsx
/**
 * Reads data-source/sample-dataset.json (read-only) and writes
 * src/data/facilities.json and src/data/markets.json.
 * Run with: npm run data
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { FacilitiesSchema, MarketsSchema, type Facility } from '../src/data/schema.js';

const SOURCE = 'data-source/sample-dataset.json';

type Row = Record<string, any>;
const src = JSON.parse(readFileSync(SOURCE, 'utf8')) as {
  singapore: Row[];
  johor: Row[];
  market_totals: Record<string, Row>;
};

const blank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const num = (v: unknown): number | null => {
  if (blank(v)) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Not numeric: ${JSON.stringify(v)}`);
  return n;
};
const text = (v: unknown): string | null => (blank(v) ? null : String(v));

const normAddress = (a: unknown): string | null => {
  if (blank(a)) return null;
  const s = String(a).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();
  return s || null;
};

function firstEventYear(timeline: Row[]): number | null {
  const years = timeline
    .map((e) => (typeof e.date === 'string' ? Number(e.date.slice(0, 4)) : NaN))
    .filter((y) => Number.isInteger(y) && y >= 1990 && y <= 2100);
  return years.length ? Math.min(...years) : null;
}

const isTenant = (r: Row) => r.record_level === 'tenant' || r.facility_type === 'tenant';

function toFacility(r: Row): Facility {
  const tenant = isTenant(r);
  const timeline = (r.timeline ?? []).map((e: Row) => ({
    kind: String(e.kind),
    date: text(e.date),
    precision: text(e.precision),
    title: text(e.title),
    summary: text(e.summary),
    confidence: text(e.confidence),
  }));
  return {
    slug: r.slug,
    name: r.name,
    operator: r.operator,
    lat: num(r.latitude) as number,
    lng: num(r.longitude) as number,
    status: r.operational_status,
    record_level: r.record_level,
    facility_type: text(r.facility_type),
    power_mw: num(r.power_capacity_mw),
    ultimate_mw: num(r.power_capacity_mw_ultimate),
    // Provenance of the capacity figure shown; fall back to the ultimate figure's when only that exists.
    provenance: text(r.capacity_provenance) ?? text(r.ultimate_provenance),
    location_precision: text(r.location_precision),
    location_disputed: r.location_disputed === true,
    pinned: !tenant,
    campus_group: text(r.campus_group),
    campus_group_size: num(r.campus_group_size),
    campus_group_label: text(r.campus_group_label),
    campus_name: text(r.campus_name),
    sibling_designations: r.sibling_designations ?? null,
    capacity_basis: text(r.capacity_basis),
    address: text(r.address),
    tenants: [],
    market_slug: r.market_slug,
    market_name: r.market_name,
    city: text(r.city),
    country: text(r.country),
    utility_provider: text(r.utility_provider),
    tier_certification: text(r.tier_certification),
    pue_design: num(r.pue_design),
    pue_actual: num(r.pue_actual),
    renewable_percent: num(r.renewable_energy_percent),
    total_building_sqft: num(r.total_building_sqft),
    data_hall_sqft: num(r.data_hall_sqft),
    timeline,
    first_event_year: firstEventYear(r.timeline ?? []),
  };
}

// Coarse outline of Singapore's main island plus Jurong Island, [lng, lat].
const SG_OUTLINE: [number, number][] = [
  [103.6, 1.3], [103.62, 1.34], [103.67, 1.38], [103.72, 1.435], [103.76, 1.45],
  [103.84, 1.455], [103.91, 1.43], [103.95, 1.39], [104.03, 1.4], [104.09, 1.33],
  [104.0, 1.26], [103.85, 1.22], [103.7, 1.2], [103.62, 1.24],
];
function inSingapore(lng: number, lat: number): boolean {
  let inside = false;
  for (let i = 0, j = SG_OUTLINE.length - 1; i < SG_OUTLINE.length; j = i++) {
    const [xi, yi] = SG_OUTLINE[i];
    const [xj, yj] = SG_OUTLINE[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const facilities: Facility[] = [...src.singapore, ...src.johor].map(toFacility);

// Warn only; never fix the row.
for (const f of facilities) {
  const sg = inSingapore(f.lng, f.lat);
  if (f.market_slug === 'singapore' && !sg) {
    console.warn(`WARN market mismatch: ${f.slug} is tagged singapore but (${f.lat}, ${f.lng}) is outside Singapore`);
  } else if (f.market_slug === 'johor' && sg) {
    console.warn(`WARN market mismatch: ${f.slug} is tagged johor but (${f.lat}, ${f.lng}) is inside Singapore`);
  }
}

// Attach tenants to their host building (same normalised address).
const hosts = new Map<string, Facility[]>();
for (const f of facilities) {
  const key = normAddress(f.address);
  if (!f.pinned || !key) continue;
  hosts.set(key, [...(hosts.get(key) ?? []), f]);
}
for (const t of facilities.filter((f) => !f.pinned)) {
  const key = normAddress(t.address);
  const candidates = key ? (hosts.get(key) ?? []).filter((h) => h.slug !== t.slug) : [];
  if (candidates.length === 0) {
    console.warn(`WARN tenant without host: ${t.slug} (address ${JSON.stringify(t.address)})`);
    continue;
  }
  if (candidates.length > 1) console.warn(`WARN tenant ${t.slug} matches ${candidates.length} hosts; using ${candidates[0].slug}`);
  candidates[0].tenants.push({ slug: t.slug, name: t.name, operator: t.operator });
}

// Roll-ups come from the published market_totals, never from summing rows.
const markets = Object.fromEntries(
  Object.entries(src.market_totals).map(([slug, m]) => [
    slug,
    {
      live_mw: m.live_mw,
      under_construction_mw: m.under_construction_mw,
      planned_mw: m.planned_mw,
      pipeline_mw: m.pipeline_mw,
      total_potential_mw: m.total_potential_mw,
      facilities_in_rollup: m.facilities_in_rollup,
    },
  ]),
);

writeFileSync('src/data/facilities.json', JSON.stringify(FacilitiesSchema.parse(facilities), null, 2) + '\n');
writeFileSync('src/data/markets.json', JSON.stringify(MarketsSchema.parse(markets), null, 2) + '\n');
console.log(`Wrote ${facilities.length} facilities, ${Object.keys(markets).length} markets`);
