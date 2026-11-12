import { useEffect, useMemo, useRef, useState } from 'react';
import { YEAR_MAX, YEAR_MIN, visibleInYear } from '../../lib/timeline.js';
import { PUBLISHED_MARKETS, checkAgainstRollups, inPublishedMarkets, liveMw, pipelineMw } from '../../lib/capacity.js';
import type { Facility, Markets } from '../../data/schema.js';
import './TimeDock.css';

export type Era = { year: number; label: string; testId: string };

/** Marked years on the track. Add an entry to add a tick. */
export const ERAS: Era[] = [
  { year: 2019, label: 'SG moratorium', testId: 'era-2019' },
];

const STEP_MS = 250;
const COUNT_MS = 400;

const MARKET_NAME: Record<string, string> = { singapore: 'Singapore', johor: 'Johor' };

/** Eases toward `target` whenever it changes. Starts at the target (no count from zero). */
function useCountUp(target: number): number {
  const [value, setValue] = useState(target);
  const valueRef = useRef(target);
  valueRef.current = value;
  useEffect(() => {
    const from = valueRef.current;
    if (from === target) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setValue(target);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      const eased = 1 - (1 - t) ** 3;
      setValue(t >= 1 ? target : from + (target - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

const fmtMw = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });

function MarketBlock({
  slug,
  all,
  rollup,
  year,
}: {
  slug: string;
  all: Facility[];
  rollup: Markets[string] | undefined;
  year: number;
}) {
  const check = useMemo(
    () => (rollup ? checkAgainstRollups(all, rollup.live_mw, rollup.pipeline_mw) : null),
    [all, rollup],
  );
  // A market that fails the check never shows derived numbers, at any year.
  const useDerived = check?.ok === true;
  const visible = useMemo(() => all.filter((f) => visibleInYear(f, year)), [all, year]);
  const live = useCountUp(useDerived ? liveMw(visible) : (check?.publishedLive ?? 0));
  const pipeline = useCountUp(useDerived ? pipelineMw(visible) : (check?.publishedPipeline ?? 0));
  const pct = live > 0 ? `${Math.round((pipeline / live) * 100)}%` : '\u2013';

  return (
    <div className="time-dock__market" data-testid={`market-${slug}`}>
      <span className="time-dock__market-name">{MARKET_NAME[slug] ?? slug}</span>
      <span className="time-dock__live mono">
        <span data-testid={`live-${slug}`}>{fmtMw(live)}</span> MW live
      </span>
      <span className="time-dock__pipeline mono">
        <span data-testid={`pipeline-${slug}`}>{fmtMw(pipeline)}</span> MW pipeline
        <span className="time-dock__pct"> ({pct} of live)</span>
      </span>
      {!useDerived && (
        <span className="time-dock__warn" data-testid={`rollup-note-${slug}`}>
          Showing published totals. Derived figures differ.
        </span>
      )}
    </div>
  );
}

export type TimeDockProps = {
  year: number;
  onYearChange: (year: number) => void;
  shown: number;
  total: number;
  facilities: Facility[];
  markets: Markets;
};

export function TimeDock({ year, onYearChange, shown, total, facilities, markets }: TimeDockProps) {
  const [playing, setPlaying] = useState(false);
  const dockRef = useRef<HTMLDivElement>(null);

  // Publish the dock's height so other chrome (the legend) can clear it.
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const root = document.documentElement;
    const publish = () => root.style.setProperty('--dock-height', `${el.offsetHeight}px`);
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--dock-height');
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (year >= YEAR_MAX) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => onYearChange(year + 1), STEP_MS);
    return () => window.clearTimeout(t);
  }, [playing, year, onYearChange]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (year >= YEAR_MAX) onYearChange(YEAR_MIN);
    setPlaying(true);
  };

  const byMarket = useMemo(() => {
    const out: Record<string, Facility[]> = {};
    for (const slug of PUBLISHED_MARKETS) out[slug] = [];
    for (const f of facilities) if (inPublishedMarkets(f.market_slug)) out[f.market_slug]!.push(f);
    return out;
  }, [facilities]);

  const pct = (y: number) => (y - YEAR_MIN) / (YEAR_MAX - YEAR_MIN);

  return (
    <div ref={dockRef} className="glass time-dock" data-testid="time-dock">
      <div className="time-dock__head">
        <span className="time-dock__year mono" data-testid="time-value">{year}</span>
        <button
          type="button"
          className="chip time-dock__play"
          data-testid="time-play"
          aria-pressed={playing}
          onClick={togglePlay}
        >
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <div className="time-dock__markets">
        {[...PUBLISHED_MARKETS].map((slug) => (
          <MarketBlock key={slug} slug={slug} all={byMarket[slug]!} rollup={markets[slug]} year={year} />
        ))}
      </div>
      <div className="time-dock__track">
        <input
          type="range"
          aria-label="Year"
          data-testid="time-slider"
          min={YEAR_MIN}
          max={YEAR_MAX}
          step={1}
          value={year}
          onChange={(e) => {
            setPlaying(false);
            onYearChange(Number(e.target.value));
          }}
        />
        {ERAS.map((era) => (
          <span
            key={era.year}
            className="time-dock__era"
            data-testid={era.testId}
            style={{ '--pos': pct(era.year) } as React.CSSProperties}
          >
            <span className="time-dock__tick" aria-hidden="true" />
            <span className="time-dock__era-label">{era.label}</span>
          </span>
        ))}
      </div>
      <p className="time-dock__note" data-testid="scrub-note">
        {shown} of {total} facilities shown
      </p>
    </div>
  );
}
