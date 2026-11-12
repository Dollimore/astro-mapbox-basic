import { formatNumber } from '../../lib/format.js';
import './Benchmark.css';

export type BenchmarkProps = {
  label: string;
  value: number | null | undefined;
  /** Every comparable value, including this facility's own. */
  cohort: number[];
  unit?: string;
  lowerIsBetter?: boolean;
};

export type Verdict = {
  text: 'Top 10%' | 'Top 25%' | 'Above median' | 'Below median' | 'Bottom 25%';
  tone: 'success' | 'info' | 'violet' | 'alert' | 'danger';
};

const MIN_COHORT = 3;

const clean = (cohort: number[]) => cohort.filter((n) => Number.isFinite(n));

/** True when a bar can honestly be drawn. */
export function canBenchmark(value: number | null | undefined, cohort: number[]): boolean {
  return typeof value === 'number' && Number.isFinite(value) && clean(cohort).length >= MIN_COHORT;
}

/** 0-100, higher is always better. Ties count half. */
export function percentile(value: number, cohort: number[], lowerIsBetter = false): number {
  const c = clean(cohort);
  let worse = 0;
  let same = 0;
  for (const n of c) {
    if (n === value) same += 1;
    else if (lowerIsBetter ? n > value : n < value) worse += 1;
  }
  return ((worse + same / 2) / c.length) * 100;
}

export function verdictFor(p: number): Verdict {
  if (p >= 90) return { text: 'Top 10%', tone: 'success' };
  if (p >= 75) return { text: 'Top 25%', tone: 'info' };
  if (p >= 50) return { text: 'Above median', tone: 'violet' };
  if (p > 25) return { text: 'Below median', tone: 'alert' };
  return { text: 'Bottom 25%', tone: 'danger' };
}

function median(sorted: number[]): number {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

const fmt = (n: number, unit?: string) =>
  `${formatNumber(Math.round(n * 100) / 100)}${unit ? ` ${unit}` : ''}`;

export function Benchmark({ label, value, cohort, unit, lowerIsBetter = false }: BenchmarkProps) {
  if (!canBenchmark(value, cohort) || typeof value !== 'number') return null;
  const sorted = clean(cohort).sort((a, b) => a - b);
  const p = percentile(value, sorted, lowerIsBetter);
  const verdict = verdictFor(p);

  return (
    <div className="kit-benchmark" data-testid="benchmark">
      <div className="kit-benchmark__head">
        <span className="kit-benchmark__label">{label}</span>
        <span className="kit-benchmark__value mono">{fmt(value, unit)}</span>
      </div>
      <div className="kit-benchmark__verdict" data-tone={verdict.tone}>
        {verdict.text}
        {lowerIsBetter && <span className="kit-benchmark__hint"> (lower is better)</span>}
      </div>
      <div
        className="kit-benchmark__bar"
        role="meter"
        aria-label={`${label}: ${verdict.text}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(p)}
      >
        <div
          className="kit-benchmark__fill"
          data-tone={verdict.tone}
          style={{ width: `${Math.round(p)}%` }}
        />
      </div>
      <div className="kit-benchmark__scale mono">
        <span>min {fmt(sorted[0])}</span>
        <span>median {fmt(median(sorted))}</span>
        <span>max {fmt(sorted[sorted.length - 1])}</span>
      </div>
    </div>
  );
}
