import { z } from 'zod';

/**
 * Accepts a number or a numeric string and turns blanks and junk into null.
 */
export const numeric = () =>
  z.preprocess((v) => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v === 'string') {
      const t = v.trim();
      if (t === '') return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    }
    return null;
  }, z.number().nullable());

const nonneg = () =>
  z.preprocess((v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
  }, z.number().nonnegative().nullable());

export const STATUSES = [
  'operational',
  'under_construction',
  'planning',
  'announced',
  'decommissioned',
] as const;
export type Status = (typeof STATUSES)[number];

export const TenantSchema = z.object({
  slug: z.string(),
  name: z.string().nullable(),
  operator: z.string().nullable(),
});

export const TimelineEventSchema = z.object({
  kind: z.string(),
  date: z.string().nullable(),
  precision: z.string().nullable(),
  title: z.string().nullable(),
  summary: z.string().nullable(),
  confidence: z.string().nullable(),
});

export const FacilitySchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  operator: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  status: z.enum(STATUSES),
  record_level: z.string(),
  facility_type: z.string().nullable(),
  power_mw: nonneg(),
  ultimate_mw: nonneg(),
  provenance: z.string().nullable(),
  location_precision: z.string().nullable(),
  location_disputed: z.boolean(),
  pinned: z.boolean().default(true),
  campus_group: z.string().nullable(),
  campus_group_size: numeric(),
  campus_group_label: z.string().nullable(),
  campus_name: z.string().nullable(),
  sibling_designations: z.string().nullable(),
  capacity_basis: z.string().nullable(),
  address: z.string().nullable(),
  tenants: z.array(TenantSchema),
  market_slug: z.string(),
  market_name: z.string(),
  city: z.string().nullable(),
  country: z.string().nullable(),
  utility_provider: z.string().nullable(),
  tier_certification: z.string().nullable(),
  pue_design: numeric(),
  pue_actual: numeric(),
  renewable_percent: numeric(),
  total_building_sqft: numeric(),
  data_hall_sqft: numeric(),
  timeline: z.array(TimelineEventSchema),
  first_event_year: numeric(),
});
export type Facility = z.infer<typeof FacilitySchema>;
export const FacilitiesSchema = z.array(FacilitySchema);

/**
 * Headline totals come from the markets file only. Facility megawatts must
 * never be summed naively: campus rows contain their buildings and tenants
 * rent space inside buildings, so a plain sum double counts.
 */
export const MarketTotalsSchema = z.object({
  live_mw: z.number(),
  under_construction_mw: z.number().optional(),
  planned_mw: z.number().optional(),
  pipeline_mw: z.number(),
  total_potential_mw: z.number().optional(),
  facilities_in_rollup: z.number(),
});
export const MarketsSchema = z.record(z.string(), MarketTotalsSchema);
export type MarketTotals = z.infer<typeof MarketTotalsSchema>;
export type Markets = z.infer<typeof MarketsSchema>;
