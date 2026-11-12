import type { Facility } from '../data/schema.js';

export const YEAR_MIN = 1995;
export const YEAR_MAX = 2026;

/** A facility with no first_event_year counts as always visible. */
export function visibleInYear(f: Pick<Facility, 'first_event_year'>, year: number): boolean {
  return f.first_event_year == null || f.first_event_year <= year;
}
