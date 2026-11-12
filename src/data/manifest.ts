import type { ZodType } from 'zod';
import { FacilitiesSchema, MarketsSchema } from './schema.js';

/** Every .json file in src/data/ must be listed here. Unlisted files fail check:data. */
export const MANIFEST: Record<string, ZodType> = {
  'facilities.json': FacilitiesSchema,
  'markets.json': MarketsSchema,
};
