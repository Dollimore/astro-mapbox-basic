import type { ReactNode } from 'react';
import type { Facility } from '../../data/schema.js';
import { Benchmark } from '../kit/Benchmark.js';
import { Icon } from '../kit/Icon.js';
import type { IconName } from '../kit/iconPaths.js';
import { titleCase } from '../../lib/format.js';
import './FacilityDetail.css';

const NS = 'Not stated';
const words = (s: string) => titleCase(s.replace(/_/g, ' '));
const mw = (n: number | null) => (n == null ? null : `${n.toLocaleString('en-GB')} MW`);

const PROVENANCE: Record<string, string> = {
  verified: 'Verified: confirmed against a primary source such as the operator or a filing.',
  unverified: 'Unverified: reported, but not confirmed against a primary source.',
  estimated: 'Estimated: worked out from other figures, not stated by the source.',
  unknown: 'Unknown: where this figure came from is not recorded.',
};

function basisText(b: string | null): string {
  if (b === 'it_load') return 'Capacity is IT load (power to the equipment only).';
  if (b === 'total_facility_power' || b === 'total_power') return 'Capacity is total facility power, including cooling.';
  return 'Basis not stated by the source. Do not assume IT load or total power.';
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  if (value == null || value === '') return null;
  return (
    <div className="fd__row"><span>{label}</span><span className="mono">{value}</span></div>
  );
}

function Section({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="fd__section">
      <h3 className="fd__h"><Icon name={icon} /> {title}</h3>
      {children}
    </section>
  );
}

const present = (...v: (string | number | null)[]) => v.some((x) => x != null && x !== '');

export function FacilityDetail({ facility: f, all }: { facility: Facility; all: Facility[] }) {
  const cohort = (pick: (x: Facility) => number | null) =>
    all.filter((x) => x.pinned).map(pick).filter((v): v is number => v != null);
  const capCohort = cohort((x) => x.power_mw);
  const pueCohort = cohort((x) => x.pue_actual ?? x.pue_design);
  const renCohort = cohort((x) => x.renewable_percent);
  const pue = f.pue_actual ?? f.pue_design;
  const hasBench =
    (f.power_mw != null && capCohort.length >= 3) ||
    (pue != null && pueCohort.length >= 3) ||
    (f.renewable_percent != null && renCohort.length >= 3);

  const events = [...f.timeline].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  return (
    <div className="fd" data-testid="facility-detail">
      <span className="fd__chip" style={{ ['--chip' as string]: `var(--status-${f.status.replace(/_/g, '-')})` }}>
        <i /> {words(f.status)}
      </span>

      {hasBench && (
        <Section icon="trend" title="Benchmark">
          <p className="fd__hint">Against all facilities on the map.</p>
          {f.power_mw != null && <Benchmark label="Capacity" value={f.power_mw} cohort={capCohort} unit="MW" />}
          {pue != null && <Benchmark label="PUE" value={pue} cohort={pueCohort} lowerIsBetter />}
          {f.renewable_percent != null && <Benchmark label="Renewable" value={f.renewable_percent} cohort={renCohort} unit="%" />}
        </Section>
      )}

      <Section icon="bolt" title="Capacity">
        <Row label="Power" value={mw(f.power_mw) ?? NS} />
        <Row label="Ultimate" value={mw(f.ultimate_mw) ?? NS} />
        <p className="fd__hint">{basisText(f.capacity_basis)}</p>
        <p className="fd__hint">{PROVENANCE[f.provenance ?? 'unknown'] ?? PROVENANCE.unknown}</p>
      </Section>

      {present(f.facility_type, f.record_level, f.total_building_sqft, f.data_hall_sqft, f.tier_certification) && (
        <Section icon="building" title="Facility">
          <Row label="Type" value={f.facility_type ? words(f.facility_type) : null} />
          <Row label="Record level" value={words(f.record_level)} />
          <Row label="Building area" value={f.total_building_sqft != null ? `${f.total_building_sqft.toLocaleString('en-GB')} sq ft` : null} />
          <Row label="Data hall" value={f.data_hall_sqft != null ? `${f.data_hall_sqft.toLocaleString('en-GB')} sq ft` : null} />
          <Row label="Tier" value={f.tier_certification} />
        </Section>
      )}

      {present(f.utility_provider, f.pue_design, f.pue_actual, f.renewable_percent) && (
        <Section icon="bolt" title="Power and cooling">
          <Row label="Utility" value={f.utility_provider} />
          <Row label="PUE design" value={f.pue_design?.toFixed(2)} />
          <Row label="PUE actual" value={f.pue_actual?.toFixed(2)} />
          <Row label="Renewable" value={f.renewable_percent != null ? `${f.renewable_percent}%` : null} />
        </Section>
      )}

      {f.tenants.length > 0 && (
        <Section icon="building" title="Tenants">
          <p className="fd__hint">Operators renting space in this building.</p>
          <ul className="fd__list" data-testid="tenants">
            {f.tenants.map((t) => (
              <li key={t.slug}>{t.operator ?? t.name}{t.name && t.operator ? <span className="fd__dim"> {t.name}</span> : null}</li>
            ))}
          </ul>
        </Section>
      )}

      <Section icon="pin" title="Location">
        <Row label="Place" value={[f.city, f.country].filter(Boolean).join(', ') || null} />
        {f.location_precision === 'locality' && <p className="fd__hint">Exact building not known, shown at the district.</p>}
        {f.location_precision === 'region' && <p className="fd__hint">Exact location not known, shown at the region.</p>}
        {f.location_precision && !['locality', 'region'].includes(f.location_precision) && (
          <Row label="Precision" value={words(f.location_precision)} />
        )}
        {f.location_disputed && <p className="fd__hint">Disputed: two operators claim this point.</p>}
      </Section>

      {events.length > 0 && (
        <Section icon="calendar" title="Timeline">
          <ul className="fd__timeline">
            {events.map((e, i) => (
              <li key={i}>
                <span className="mono fd__dim">{e.date ?? NS}</span>
                <strong>{e.title ?? words(e.kind)}</strong>
                {e.summary && <p>{e.summary}</p>}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
