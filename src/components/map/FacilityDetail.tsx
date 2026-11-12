import { useMemo, useRef, type ReactNode } from 'react';
import { DetailSidebar } from '../kit/DetailSidebar.js';
import { Benchmark, canBenchmark } from '../kit/Benchmark.js';
import { Icon } from '../kit/Icon.js';
import type { IconName } from '../kit/iconPaths.js';
import { formatNumber, titleCase } from '../../lib/format.js';
import type { Facility, Status } from '../../data/schema.js';
import './FacilityDetail.css';

export const STATUS_LABEL: Record<Status, string> = {
  operational: 'Operational',
  under_construction: 'Under construction',
  planning: 'Planning',
  announced: 'Announced',
  decommissioned: 'Decommissioned',
};

const NOT_STATED = 'Not stated';

const PROVENANCE: Record<string, string> = {
  verified: 'Verified: confirmed against a primary source such as the operator or a filing.',
  unverified: 'Unverified: reported, but not confirmed against a primary source.',
  estimated: 'Estimated: worked out from other figures, not stated by the operator.',
  unknown: 'Unknown: where this figure came from is not recorded.',
};

const BASIS: Record<string, string> = {
  it_load: 'IT load: power available to the computing equipment only.',
  total_facility_power: 'Total facility power: everything the site draws, cooling and overheads included.',
  unstated: 'Basis not stated by the source. Do not assume IT load or total power.',
};

const clean = (s: string | null | undefined): string | null => {
  const t = s?.trim();
  return t ? t : null;
};
const num = (n: number | null | undefined): number | null =>
  typeof n === 'number' && Number.isFinite(n) ? n : null;
const humanise = (s: string) => titleCase(s.replace(/_/g, ' '));

function Section({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="facility-detail__section">
      <h3 className="facility-detail__heading"><Icon name={icon} />{title}</h3>
      {children}
    </section>
  );
}

type Row = [label: string, value: string | null, keepBlank?: boolean];

function Rows({ rows }: { rows: Row[] }) {
  return (
    <dl className="facility-detail__rows">
      {rows.map(([label, value, keepBlank]) =>
        value === null && !keepBlank ? null : (
          <div key={label} className="facility-detail__row">
            <dt>{label}</dt>
            <dd className="mono">{value ?? NOT_STATED}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

function formatDate(date: string | null): string | null {
  const d = clean(date);
  if (!d) return null;
  const parsed = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function locationLine(precision: string | null): string | null {
  switch (precision) {
    case 'locality': return 'Exact building not known, shown at the district.';
    case 'rooftop': return 'Exact building location.';
    case 'region': return 'Only the wider region is known, shown at its centre.';
    case null: return null;
    default: return `Location precision: ${humanise(precision)}.`;
  }
}

export type FacilityDetailProps = {
  facility: Facility | null;
  /** Every facility, the cohort for the benchmark bars. */
  all: Facility[];
  onClose: () => void;
};

export function FacilityDetail({ facility, all, onClose }: FacilityDetailProps) {
  // Keep the last facility on screen while the panel slides out.
  const last = useRef<Facility | null>(null);
  if (facility) last.current = facility;
  const f = facility ?? last.current;

  const cohorts = useMemo(() => ({
    mw: all.map((x) => num(x.power_mw)).filter((n): n is number => n !== null),
    pue: all.map((x) => num(x.pue_actual)).filter((n): n is number => n !== null),
    ren: all.map((x) => num(x.renewable_percent)).filter((n): n is number => n !== null),
  }), [all]);

  return (
    <DetailSidebar open={facility !== null} title={f?.name ?? ''} eyebrow={clean(f?.operator) ?? undefined} onClose={onClose}>
      {f && <Body f={f} cohorts={cohorts} />}
    </DetailSidebar>
  );
}

function Body({ f, cohorts }: { f: Facility; cohorts: { mw: number[]; pue: number[]; ren: number[] } }) {
  const mw = num(f.power_mw);
  const ultimate = num(f.ultimate_mw);
  const pueActual = num(f.pue_actual);
  const pueDesign = num(f.pue_design);
  const renewable = num(f.renewable_percent);
  const sqft = num(f.total_building_sqft);

  const benchmarks = [
    canBenchmark(mw, cohorts.mw) && <Benchmark key="mw" label="Capacity" value={mw} cohort={cohorts.mw} unit="MW" />,
    canBenchmark(pueActual, cohorts.pue) && (
      <Benchmark key="pue" label="PUE" value={pueActual} cohort={cohorts.pue} lowerIsBetter />
    ),
    canBenchmark(renewable, cohorts.ren) && (
      <Benchmark key="ren" label="Renewable" value={renewable} cohort={cohorts.ren} unit="%" />
    ),
  ].filter(Boolean);

  const basisKey = clean(f.capacity_basis);
  const basis = basisKey ? (BASIS[basisKey] ?? `Basis: ${humanise(basisKey)}.`) : null;
  const provKey = clean(f.provenance);
  const provenance = provKey ? (PROVENANCE[provKey] ?? humanise(provKey)) : null;
  const hasCapacity = mw !== null || ultimate !== null || basis !== null || provenance !== null;

  const facilityRows: Row[] = [
    ['Type', clean(f.facility_type) ? titleCase(clean(f.facility_type)!) : null],
    ['Record level', clean(f.record_level) ? titleCase(clean(f.record_level)!) : null],
    ['Floor area', sqft !== null ? `${formatNumber(sqft)} sq ft` : null],
    ['Tier', clean(f.tier_certification) ? humanise(clean(f.tier_certification)!) : null],
  ];
  const powerRows: Row[] = [
    ['Utility', clean(f.utility_provider)],
    ['PUE design', pueDesign !== null ? pueDesign.toFixed(2) : null],
    ['PUE actual', pueActual !== null ? pueActual.toFixed(2) : null],
    ['Renewable', renewable !== null ? `${formatNumber(renewable)}%` : null],
  ];

  const tenants = f.tenants.filter((t) => clean(t.name));
  const place = [clean(f.city), clean(f.country)].filter(Boolean).join(', ') || null;
  const precision = locationLine(clean(f.location_precision));
  const events = [...f.timeline].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  const show = (rows: Row[]) => rows.some(([, v]) => v !== null);

  return (
    <>
      <span className="facility-detail__chip" data-status={f.status} data-testid="facility-status">
        {STATUS_LABEL[f.status]}
      </span>

      {benchmarks.length > 0 && (
        <Section icon="trend" title="Benchmark">
          <p className="facility-detail__note facility-detail__note--muted">Against all facilities on the map.</p>
          {benchmarks}
        </Section>
      )}

      {hasCapacity && (
        <Section icon="bolt" title="Capacity">
          <Rows rows={[
            ['Power', mw !== null ? `${formatNumber(mw)} MW` : null, true],
            ['Ultimate', ultimate !== null ? `${formatNumber(ultimate)} MW` : null, true],
          ]} />
          {basis && <p className="facility-detail__note">{basis}</p>}
          {provenance && <p className="facility-detail__note facility-detail__note--muted">{provenance}</p>}
        </Section>
      )}

      {show(facilityRows) && (
        <Section icon="building" title="Facility"><Rows rows={facilityRows} /></Section>
      )}

      {show(powerRows) && (
        <Section icon="bolt" title="Power and cooling"><Rows rows={powerRows} /></Section>
      )}

      {tenants.length > 0 && (
        <Section icon="building" title="Tenants">
          <ul className="facility-detail__list">
            {tenants.map((t) => (
              <li key={t.slug} className="facility-detail__event-title">{t.name}</li>
            ))}
          </ul>
        </Section>
      )}

      {(place || precision || f.location_disputed) && (
        <Section icon="pin" title="Location">
          {place && <Rows rows={[['Place', place]]} />}
          {precision && <p className="facility-detail__note">{precision}</p>}
          {f.location_disputed && (
            <p className="facility-detail__note">Disputed: two operators claim this point.</p>
          )}
        </Section>
      )}

      {events.length > 0 && (
        <Section icon="calendar" title="Timeline">
          <ul className="facility-detail__list">
            {events.map((e, i) => {
              const title = clean(e.title) ?? humanise(e.kind);
              const summary = clean(e.summary);
              return (
                <li key={`${e.date}-${i}`}>
                  <div className="facility-detail__event-date mono">{formatDate(e.date) ?? NOT_STATED}</div>
                  <div className="facility-detail__event-title">{title}</div>
                  {summary && <p className="facility-detail__event-summary">{summary}</p>}
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </>
  );
}
