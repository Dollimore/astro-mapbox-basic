/** Simple glyphs on a 24x24 grid, filled. Used for canvas markers and the legend. */
export const ICON_PATHS = {
  campus: 'M3 21V10l6-3v14H3zm8 0V4l10 4v13H11zm3-4h2v-2h-2v2zm0-4h2v-2h-2v2zm4 4h1v-2h-1v2zm0-4h1v-2h-1v2z',
  server: 'M4 4h16v6H4V4zm2 2v2h2V6H6zm-2 8h16v6H4v-6zm2 2v2h2v-2H6z',
  building: 'M6 3h12v18h-4v-4h-4v4H6V3zm3 3v2h2V6H9zm4 0v2h2V6h-2zm-4 4v2h2v-2H9zm4 0v2h2v-2h-2z',
  company: 'M3 21V9h7V3h11v18H3zm3-3h2v-2H6v2zm0-4h2v-2H6v2zm7-9v2h2V5h-2zm0 4v2h2V9h-2zm0 4v2h2v-2h-2zm4-8v2h1V5h-1zm0 4v2h1V9h-1z',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6l1-8z',
  pin: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z',
  calendar: 'M7 2h2v2h6V2h2v2h3v18H4V4h3V2zm-1 8v10h12V10H6z',
  trend: 'M16 6h6v6l-2.3-2.3-6.2 6.2-4-4L4.4 18 3 16.6l6.5-6.5 4 4 5.1-5.1L16 6z',
} as const;

export type IconName = keyof typeof ICON_PATHS;

export const FACILITY_TYPES = ['hyperscale', 'colocation', 'wholesale', 'enterprise', 'unknown'] as const;
export type FacilityType = (typeof FACILITY_TYPES)[number];

export const FACILITY_TYPE_ICON: Record<FacilityType, IconName> = {
  hyperscale: 'campus',
  colocation: 'server',
  wholesale: 'building',
  enterprise: 'company',
  unknown: 'server',
};

export function normaliseType(t: string | null | undefined): FacilityType {
  return (FACILITY_TYPES as readonly string[]).includes(t ?? '') ? (t as FacilityType) : 'unknown';
}
