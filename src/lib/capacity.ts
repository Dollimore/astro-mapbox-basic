import type { Facility } from '../data/schema.js';

/**
 * CAPACITY DERIVATION
 *
 * The published roll-ups in markets.json are the authority. These helpers
 * derive the same figures from facility rows so the dock can move with the
 * year, and checkAgainstRollups proves the derivation matches before any
 * derived number is shown.
 *
 * Why only "building" and "campus" rows count: tenants are the contained
 * rows, not campuses. A tenant sits inside a building or campus that is
 * already counted, and tenants carry no megawatts of their own. Summing them
 * (or any other record level) would double count capacity or add blanks.
 *
 * Live is the present power_mw of operational rows. Pipeline is
 * max(ultimate_mw, power_mw) for under construction, planning and announced
 * rows, because a row's ultimate build-out can exceed what is stated today.
 * Decommissioned rows count toward neither.
 */

export const PUBLISHED_MARKETS: ReadonlySet<string> = new Set(['singapore', 'johor']);

export function inPublishedMarkets(marketSlug: string): boolean {
  return PUBLISHED_MARKETS.has(marketSlug);
}

type CapacityRow = Pick<Facility, 'status' | 'record_level' | 'power_mw' | 'ultimate_mw'>;

const COUNTED_LEVELS = new Set(['building', 'campus']);
const PIPELINE_STATUSES = new Set(['under_construction', 'planning', 'announced']);
const TOLERANCE_MW = 1;

const counts = (f: CapacityRow) => COUNTED_LEVELS.has(f.record_level);

export function liveMw(facilities: readonly CapacityRow[]): number {
  let sum = 0;
  for (const f of facilities) {
    if (counts(f) && f.status === 'operational') sum += f.power_mw ?? 0;
  }
  return sum;
}

export function pipelineMw(facilities: readonly CapacityRow[]): number {
  let sum = 0;
  for (const f of facilities) {
    if (counts(f) && PIPELINE_STATUSES.has(f.status)) {
      sum += Math.max(f.ultimate_mw ?? 0, f.power_mw ?? 0);
    }
  }
  return sum;
}

export type RollupCheck = {
  ok: boolean;
  derivedLive: number;
  derivedPipeline: number;
  publishedLive: number;
  publishedPipeline: number;
};

export function checkAgainstRollups(
  all: readonly CapacityRow[],
  publishedLive: number,
  publishedPipeline: number,
): RollupCheck {
  const derivedLive = liveMw(all);
  const derivedPipeline = pipelineMw(all);
  return {
    ok:
      Math.abs(derivedLive - publishedLive) <= TOLERANCE_MW &&
      Math.abs(derivedPipeline - publishedPipeline) <= TOLERANCE_MW,
    derivedLive,
    derivedPipeline,
    publishedLive,
    publishedPipeline,
  };
}
