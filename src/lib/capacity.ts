import type { Facility } from '../data/schema.js';

/**
 * Capacity rules.
 *
 * Tenants are the contained rows, not campuses. A tenant rents space inside
 * someone else's building, so the host building's row already carries the
 * megawatts, and tenants carry no megawatts of their own. Only rows at record
 * level "building" or "campus" count; a tenant never adds to a total.
 */
export const PUBLISHED_MARKETS = new Set(['singapore', 'johor']);

export function inPublishedMarkets(f: Pick<Facility, 'market_slug'>): boolean {
  return PUBLISHED_MARKETS.has(f.market_slug);
}

const COUNTED = (f: Facility) => f.record_level === 'building' || f.record_level === 'campus';
const PIPELINE = new Set(['under_construction', 'planning', 'announced']);

export function liveMw(facilities: Facility[]): number {
  return facilities
    .filter((f) => COUNTED(f) && f.status === 'operational')
    .reduce((sum, f) => sum + (f.power_mw ?? 0), 0);
}

export function pipelineMw(facilities: Facility[]): number {
  return facilities
    .filter((f) => COUNTED(f) && PIPELINE.has(f.status))
    .reduce((sum, f) => sum + Math.max(f.ultimate_mw ?? 0, f.power_mw ?? 0), 0);
}

export type RollupCheck = {
  ok: boolean;
  derivedLive: number;
  derivedPipeline: number;
  publishedLive: number;
  publishedPipeline: number;
};

export function checkAgainstRollups(all: Facility[], publishedLive: number, publishedPipeline: number): RollupCheck {
  const derivedLive = liveMw(all);
  const derivedPipeline = pipelineMw(all);
  return {
    ok: Math.abs(derivedLive - publishedLive) <= 1 && Math.abs(derivedPipeline - publishedPipeline) <= 1,
    derivedLive,
    derivedPipeline,
    publishedLive,
    publishedPipeline,
  };
}
