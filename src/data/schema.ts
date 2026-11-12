import { z } from 'zod';

/**
 * THE CONTRACT. Frozen after Phase 0 of any project built on this template.
 * If the data demands a change, stop and renegotiate PLAN.md with the human.
 *
 * CAPACITY RULE: headline totals (live, under construction, planned, pipeline,
 * total potential) come from the markets file ONLY (MarketsSchema, built from
 * the published roll-ups). Facility megawatts must NEVER be summed naively to
 * reproduce them: rows overlap (campus vs building), tenants sit inside other
 * operators' buildings, and many rows carry unverified or blank capacity.
 */

/** Accepts a number or a numeric string; blanks (null, undefined, "") become null. */
export function numeric(inner: z.ZodNumber = z.number()) {
  return z.preprocess((v) => {
    if (v === undefined || v === null) return null;
    if (typeof v === 'string') {
      const s = v.trim();
      if (s === '') return null;
      const n = Number(s);
      return Number.isFinite(n) ? n : v; // non-numeric stays a string and fails validation
    }
    return v;
  }, inner.nullable());
}

export const STATUSES = [
  'operational',
  'under_construction',
  'planning',
  'announced',
  'decommissioned',
] as const;
export type Status = (typeof STATUSES)[number];

const str = z.string().nullable();

export const TenantSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  operator: str,
});

export const TimelineEventSchema = z.object({
  kind: z.string().min(1),
  date: str,
  precision: str,
  title: str,
  summary: str,
  confidence: str,
});

export const FacilitySchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  operator: z.string().min(1),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  status: z.enum(STATUSES),
  record_level: z.string().min(1),
  facility_type: str,
  power_mw: numeric(z.number().nonnegative()),
  ultimate_mw: numeric(z.number().nonnegative()),
  provenance: str,
  location_precision: str,
  location_disputed: z.boolean(),
  pinned: z.boolean().default(true),
  campus_group: str,
  campus_group_size: numeric(),
  campus_group_label: str,
  campus_name: str,
  sibling_designations: z.union([z.string(), z.array(z.string())]).nullable(),
  capacity_basis: str,
  address: str,
  tenants: z.array(TenantSchema).default([]),
  market_slug: z.string().min(1),
  market_name: z.string().min(1),
  city: str,
  country: str,
  utility_provider: str,
  tier_certification: str,
  pue_design: numeric(),
  pue_actual: numeric(),
  renewable_percent: numeric(),
  total_building_sqft: numeric(),
  data_hall_sqft: numeric(),
  timeline: z.array(TimelineEventSchema),
  first_event_year: z.number().int().nullable(),
});

export const FacilitiesSchema = z.array(FacilitySchema);

/** Published roll-up for one market. The only source of headline totals. */
export const MarketTotalsSchema = z.object({
  live_mw: z.number().nonnegative(),
  under_construction_mw: z.number().nonnegative(),
  planned_mw: z.number().nonnegative(),
  pipeline_mw: z.number().nonnegative(),
  total_potential_mw: z.number().nonnegative(),
  facilities_in_rollup: z.number().int().nonnegative(),
});

/** Keyed by market slug. */
export const MarketsSchema = z.record(z.string().min(1), MarketTotalsSchema);

export type Tenant = z.infer<typeof TenantSchema>;
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;
export type Facility = z.infer<typeof FacilitySchema>;
export type MarketTotals = z.infer<typeof MarketTotalsSchema>;
export type Markets = z.infer<typeof MarketsSchema>;
