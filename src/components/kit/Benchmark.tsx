import './Benchmark.css';

export type BenchmarkProps = {
  label: string;
  value: number;
  cohort: number[];
  unit?: string;
  lowerIsBetter?: boolean;
};

const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-GB');

function verdict(p: number): { text: string; tone: string } {
  if (p >= 90) return { text: 'Top 10%', tone: 'success' };
  if (p >= 75) return { text: 'Top 25%', tone: 'info' };
  if (p >= 50) return { text: 'Above median', tone: 'brand' };
  if (p > 25) return { text: 'Below median', tone: 'alert' };
  return { text: 'Bottom 25%', tone: 'danger' };
}

/** Where a value sits in its cohort. Renders nothing for fewer than 3 values. */
export function Benchmark({ label, value, cohort, unit, lowerIsBetter = false }: BenchmarkProps) {
  const values = cohort.filter((v) => Number.isFinite(v));
  if (values.length < 3 || !Number.isFinite(value)) return null;
  const sorted = [...values].sort((a, b) => a - b);
  // Percentile of "better than": ties count half.
  const beaten = sorted.filter((v) => (lowerIsBetter ? v > value : v < value)).length;
  const tied = sorted.filter((v) => v === value).length;
  const percentile = Math.round(((beaten + tied / 2) / sorted.length) * 100);
  const v = verdict(percentile);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return (
    <div className="kit-bench" data-testid="benchmark">
      <div className="kit-bench__row">
        <span>{label}</span>
        <span className="mono">{fmt(value)}{unit ? ` ${unit}` : ''}</span>
      </div>
      <p className="kit-bench__verdict" data-tone={v.tone}>{v.text}</p>
      <div className="kit-bench__bar" role="presentation">
        <div className="kit-bench__fill" data-tone={v.tone} style={{ width: `${Math.max(percentile, 3)}%` }} />
      </div>
      <div className="kit-bench__range mono">
        <span>min {fmt(sorted[0])}</span>
        <span>median {fmt(median)}</span>
        <span>max {fmt(sorted[sorted.length - 1])}</span>
      </div>
    </div>
  );
}
