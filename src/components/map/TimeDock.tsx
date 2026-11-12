import { useEffect, useRef } from 'react';
import { YEAR_MAX, YEAR_MIN } from '../../lib/timeline.js';
import './TimeDock.css';

export type Era = { year: number; label: string; testId: string };
export const ERAS: Era[] = [{ year: 2019, label: 'SG moratorium', testId: 'era-2019' }];

export type TimeDockProps = {
  year: number;
  onYear: (y: number) => void;
  shown: number;
  total: number;
  playing: boolean;
  onPlayToggle: () => void;
};

export function TimeDock({ year, onYear, shown, total, playing, onPlayToggle }: TimeDockProps) {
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
