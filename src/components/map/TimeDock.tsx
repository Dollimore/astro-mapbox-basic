import { useEffect, useRef, useState } from 'react';
import { YEAR_MAX, YEAR_MIN } from '../../lib/timeline.js';
import './TimeDock.css';

export type Era = { year: number; label: string; testId: string };

/** Marked years on the track. Add an entry to add a tick. */
export const ERAS: Era[] = [
  { year: 2019, label: 'SG moratorium', testId: 'era-2019' },
];

const STEP_MS = 250;

export type TimeDockProps = {
  year: number;
  onYearChange: (year: number) => void;
  shown: number;
  total: number;
};

export function TimeDock({ year, onYearChange, shown, total }: TimeDockProps) {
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
