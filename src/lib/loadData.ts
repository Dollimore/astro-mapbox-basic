import { FacilitiesSchema, MarketsSchema, type Facility, type Markets } from '../data/schema.js';
import facilities from '../data/facilities.json';
import markets from '../data/markets.json';

/**
 * Parse at the boundary. Every component downstream can then trust every
 * record. Headline totals come from loadMarkets() only, never from summing
 * facility megawatts.
 */
export function loadFacilities(): Facility[] {
  const result = FacilitiesSchema.safeParse(facilities);
  if (!result.success) {
    throw new Error(`src/data/facilities.json failed validation: ${result.error.message}`);
  }
  return result.data;
}

export function loadMarkets(): Markets {
  const result = MarketsSchema.safeParse(markets);
  if (!result.success) {
    throw new Error(`src/data/markets.json failed validation: ${result.error.message}`);
  }
  return result.data;
}
