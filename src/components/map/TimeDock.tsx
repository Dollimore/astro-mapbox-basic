import { useEffect, useRef, useState } from 'react';
import { YEAR_MAX, YEAR_MIN } from '../../lib/timeline.js';
import './TimeDock.css';

export type Era = { year: number; label: string; testId: string };
export const ERAS: Era[] = [{ year: 2019, label: 'SG moratorium', testId: 'era-2019' }];

export type MarketBlock = {
  slug: string;
  name: string;
  live: number;
  pipeline: number;
  /** True when the derived figures failed the roll-up check and published ones are shown. */
  fellBack: boolean;
};

/** Counts smoothly towards the target whenever it changes. */
function useCountUp(target: number, ms = 400): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const current = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const begin = current.current;
    from.current = begin;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const v = begin + (target - begin) * (1 - Math.pow(1 - k, 3));
      current.current = v;
      setValue(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-GB', { maximumFractionDigits: 1 });

function MarketCard({ m }: { m: MarketBlock }) {
  const live = useCountUp(m.live);
  const pipeline = useCountUp(m.pipeline);
  const pct = m.live > 0 ? Math.round((m.pipeline / m.live) * 100) : null;
  return (
    <div className="time-dock__market" data-testid={`market-${m.slug}`}>
      <span className="time-dock__market-name">{m.name}</span>
      <span className="time-dock__live mono">
        <span data-testid={`live-${m.slug}`}>{fmt(live)}</span> MW live
      </span>
      <span className="time-dock__pipeline mono">
        <span data-testid={`pipeline-${m.slug}`}>{fmt(pipeline)}</span> MW pipeline
        {pct !== null ? ` (${pct}% of live)` : ''}
      </span>
      {m.fellBack && <span className="time-dock__warn">Showing published totals. Derived figures differ.</span>}
    </div>
  );
}

export type TimeDockProps = {
  markets: MarketBlock[];
  year: number;
  onYear: (y: number) => void;
  shown: number;
  total: number;
  playing: boolean;
  onPlayToggle: () => void;
};

export function TimeDock({ markets, year, onYear, shown, total, playing, onPlayToggle }: TimeDockProps) {
  const ref = useRef<HTMLDivElement>(null);

  // Publish the dock height so other chrome can clear it.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () =>
      document.documentElement.style.setProperty('--dock-height', `${el.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pct = (y: number) => ((y - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * 100;

  return (
    <div ref={ref} className="glass time-dock" data-testid="time-dock">
      <div className="time-dock__markets">
        {markets.map((m) => <MarketCard key={m.slug} m={m} />)}
      </div>
      <div className="time-dock__head">
        <span className="time-dock__year mono" data-testid="time-value">{year}</span>
        <button type="button" className="time-dock__play" onClick={onPlayToggle} data-playing={playing}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <div className="time-dock__track">
        <input
          type="range"
          min={YEAR_MIN}
          max={YEAR_MAX}
          step={1}
          value={year}
          aria-label="Year"
          data-testid="time-slider"
          onChange={(e) => onYear(Number(e.target.value))}
        />
        <div className="time-dock__eras">
          {ERAS.map((era) => (
            <span key={era.year} className="time-dock__era" style={{ left: `${pct(era.year)}%` }} data-testid={era.testId}>
              <i />
              <b>{era.label}</b>
            </span>
          ))}
        </div>
      </div>
      <p className="time-dock__note" data-testid="scrub-note">
        {shown} of {total} facilities shown
      </p>
    </div>
  );
}
