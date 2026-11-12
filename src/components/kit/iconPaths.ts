/** Simple 24x24 SVG path glyphs, filled. */
export const ICON_PATHS = {
  campus: 'M3 21V9l5-3v15H3Zm7 0V4l5 2v15h-5Zm7 0V11l4 2v8h-4ZM5 11h1.5v1.5H5V11Zm0 3h1.5v1.5H5V14Zm7-7h1.5v1.5H12V7Zm0 3h1.5v1.5H12V10Zm0 3h1.5v1.5H12V13Z',
  server: 'M4 4h16v6H4V4Zm0 10h16v6H4v-6ZM6.5 6v2H8V6H6.5Zm0 10v2H8v-2H6.5ZM11 6.5h6v1H11v-1Zm0 10h6v1h-6v-1Z',
  building: 'M5 21V5l9-2v18h-9Zm11 0V9l4 1v11h-4ZM7.5 7v1.5H9V7H7.5Zm3 0v1.5H12V7h-1.5ZM7.5 11v1.5H9V11H7.5Zm3 0v1.5H12V11h-1.5ZM7.5 15v1.5H9V15H7.5Zm3 0v1.5H12V15h-1.5Z',
  company: 'M4 20V8h6V4h10v16H4Zm2-10v2h2v-2H6Zm0 4v2h2v-2H6Zm6-8v2h2V6h-2Zm4 0v2h2V6h-2Zm-4 4v2h2v-2h-2Zm4 0v2h2v-2h-2Zm-4 4v2h2v-2h-2Zm4 0v2h2v-2h-2Z',
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z',
  pin: 'M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.500a2.5 2.5 0 0 1 0 5Z',
  calendar: 'M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2H7Zm-2 8h14v10H5V10Z',
  trend: 'M3 17l6-6 4 4 8-8v5h2V4h-8v2h5l-7 7-4-4-8 8 2 0Z',
} as const;
export type IconName = keyof typeof ICON_PATHS;

export const FACILITY_TYPE_ICON: Record<string, IconName> = {
  hyperscale: 'campus',
  colocation: 'server',
  wholesale: 'building',
  enterprise: 'company',
  unknown: 'server',
};

export function iconForType(type: string | null | undefined): IconName {
  return FACILITY_TYPE_ICON[type ?? 'unknown'] ?? FACILITY_TYPE_ICON.unknown;
}
