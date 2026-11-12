import type { z } from 'zod';
import { FacilitiesSchema, MarketsSchema } from './schema.js';

/**
 * Every .json file in src/data/ must be listed here with its schema.
 * check:data fails on any file that is not in this map.
 */
export const MANIFEST: Record<string, z.ZodType> = {
  'facilities.json': FacilitiesSchema,
  'markets.json': MarketsSchema,
};
