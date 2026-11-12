/**
 * Reads data-source/sample-dataset.json (read-only) and writes
 * src/data/facilities.json and src/data/markets.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { FacilitiesSchema, MarketsSchema, type Facility } from '../src/data/schema.js';

type Raw = Record<string, any>;
const src = JSON.parse(readFileSync('data-source/sample-dataset.json', 'utf8'));

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v));
const normAddr = (a: unknown) =>
  String(a ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

function firstEventYear(timeline: Raw[]): number | null {
  const years = (timeline ?? [])
    .map((e) => (e.date ? Number(String(e.date).slice(0, 4)) : NaN))
    .filter((y) => Number.isFinite(y) && y >= 1990 && y <= 2100);
  return years.length ? Math.min(...years) : null;
}

// Rough market check: Singapore's northern coast as a few points (lng, lat). Warn only, never fix.
const NORTH_COAST: [number, number][] = [[103.6, 1.34], [103.7, 1.43], [103.8, 1.47], [104.0, 1.45]];
const inSingapore = (lat: number, lng: number) => {
  if (lng < 103.6 || lng > 104.05 || lat < 1.16) return false;
  let limit = 1.45;
  for (let i = 0; i < NORTH_COAST.length - 1; i++) {
    const [x0, y0] = NORTH_COAST[i], [x1, y1] = NORTH_COAST[i + 1];
    if (lng >= x0 && lng <= x1) limit = y0 + ((lng - x0) / (x1 - x0)) * (y1 - y0);
  }
  return lat <= limit;
};

const rows: Raw[] = [
  ...(src.singapore as Raw[]).map((r) => ({ ...r, _market: 'singapore' })),
  ...(src.johor as Raw[]).map((r) => ({ ...r, _market: 'johor' })),
];

function toFacility(r: Raw): Facility {
  const isTenant = r.record_level === 'tenant';
  const campusGroup = str(r.campus_group);
  return {
    slug: r.slug,
    name: r.name,
    operator: str(r.operator),
    lat: Number(r.latitude),
    lng: Number(r.longitude),
    status: r.operational_status,
    record_level: r.record_level,
    facility_type: str(r.facility_type),
    power_mw: num(r.power_capacity_mw),
    ultimate_mw: num(r.power_capacity_mw_ultimate),
    provenance: str(r.capacity_provenance) ?? str(r.ultimate_provenance),
    location_precision: str(r.location_precision),
    location_disputed: r.location_disputed === true,
    pinned: !isTenant,
    campus_group: campusGroup,
    campus_group_size: num(r.campus_group_size),
    campus_group_label: str(r.campus_group_label),
    campus_name: str(r.campus_name),
    sibling_designations: str(r.sibling_designations),
    capacity_basis: str(r.capacity_basis),
    address: str(r.address),
    tenants: [],
    market_slug: r.market_slug ?? r._market,
    market_name: r.market_name ?? r._market,
    city: str(r.city),
    country: str(r.country),
    utility_provider: str(r.utility_provider),
    tier_certification: str(r.tier_certification),
    pue_design: num(r.pue_design),
    pue_actual: num(r.pue_actual),
    renewable_percent: num(r.renewable_energy_percent),
    total_building_sqft: num(r.total_building_sqft),
    data_hall_sqft: num(r.data_hall_sqft),
    timeline: (r.timeline ?? []).map((e: Raw) => ({
      kind: e.kind,
      date: str(e.date),
      precision: str(e.precision),
      title: str(e.title),
      summary: str(e.summary),
      confidence: str(e.confidence),
    })),
    first_event_year: firstEventYear(r.timeline ?? []),
  };
}

const facilities = rows.map(toFacility);

// Attach each tenant to its host building (same normalised address).
let attached = 0;
for (const t of facilities.filter((f) => !f.pinned)) {
  const key = normAddr(t.address);
  const host = key
    ? facilities.find((f) => f.pinned && normAddr(f.address) === key && f.slug !== t.slug)
    : undefined;
  if (host) {
    host.tenants.push({ slug: t.slug, name: t.name, operator: t.operator });
    attached++;
  } else {
    console.warn(`WARN tenant ${t.slug} has no host building at its address; left unattached`);
  }
}

for (const f of facilities) {
  const sg = inSingapore(f.lat, f.lng);
  if ((f.market_slug === 'singapore') !== sg) {
    console.warn(`WARN ${f.slug}: market ${f.market_slug} looks wrong for ${f.lat}, ${f.lng}; row left as it is`);
  }
}

const markets = MarketsSchema.parse(
  Object.fromEntries(
    Object.entries(src.market_totals as Record<string, Raw>).map(([k, v]) => {
      const { source: _s, ...rest } = v;
      return [k, rest];
    }),
  ),
);

writeFileSync('src/data/facilities.json', JSON.stringify(FacilitiesSchema.parse(facilities), null, 2) + '\n');
writeFileSync('src/data/markets.json', JSON.stringify(markets, null, 2) + '\n');
for (const m of Object.keys(markets)) {
  const c = facilities.filter((f) => f.market_slug === m);
  console.log(`${m}: ${c.length} rows, ${c.filter((f) => f.pinned).length} pinned`);
}
console.log(`tenants attached: ${attached}`);
console.log(`Wrote ${facilities.length} facilities, ${Object.keys(markets).length} markets`);
