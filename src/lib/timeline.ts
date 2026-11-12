import type { Facility } from '../data/schema.js';

export const YEAR_MIN = 1995;
export const YEAR_MAX = 2026;

/** Visible when its first event is on or before the year; no year means always visible. */
export function visibleInYear(f: Pick<Facility, 'first_event_year'>, year: number): boolean {
  return f.first_event_year == null || f.first_event_year <= year;
}
