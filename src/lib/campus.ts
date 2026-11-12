import { STATUSES, type Facility, type Status } from '../data/schema.js';
import { normaliseType, type FacilityType } from '../components/kit/iconPaths.js';

/**
 * One drawn marker: a single pinned facility, or a stack of several that share
 * a campus_group key. Stacks form on the key alone. Coordinates and campus_name
 * are never evidence: placeholder points are shared by unrelated rows and one
 * estate holds rival operators on the same point. An unknown operator is not
 * evidence of a shared key either.
 */
export type Marker = {
  /** Facility slug, or `stack:<campus_group>` for a stack. */
  slug: string;
  kind: 'single' | 'stack';
  lat: number;
  lng: number;
  status: Status;
  facility_type: FacilityType;
  /** Earliest first_event_year among members, so the year filter treats it like any marker. */
  first_event_year: number | null;
  members: Facility[];
  label: string | null;
};

export const STACK_PREFIX = 'stack:';
export const isStackId = (id: string | null): boolean => !!id && id.startsWith(STACK_PREFIX);

/** operational beats under_construction beats planning beats announced beats decommissioned. */
export function mostAdvanced(statuses: Status[]): Status {
  return statuses.reduce((best, s) => (STATUSES.indexOf(s) < STATUSES.indexOf(best) ? s : best));
}

export function buildMarkers(facilities: Facility[]): Marker[] {
  const pinned = facilities.filter((f) => f.pinned);
  const byKey = new Map<string, Facility[]>();
  for (const f of pinned) {
    const key = f.campus_group;
    if (typeof key !== 'string' || key.trim() === '') continue;
    const list = byKey.get(key);
    if (list) list.push(f);
    else byKey.set(key, [f]);
  }

  const markers: Marker[] = [];
  const grouped = new Set<string>();
  for (const [key, members] of byKey) {
    if (members.length < 2) continue; // a group of one is not a group
    members.forEach((m) => grouped.add(m.slug));
    const years = members.map((m) => m.first_event_year).filter((y): y is number => y != null);
    markers.push({
      slug: STACK_PREFIX + key,
      kind: 'stack',
      lat: members.reduce((a, m) => a + m.lat, 0) / members.length,
      lng: members.reduce((a, m) => a + m.lng, 0) / members.length,
      status: mostAdvanced(members.map((m) => m.status)),
      facility_type: 'unknown',
      first_event_year: years.length ? Math.min(...years) : null,
      members,
      label: members.find((m) => m.campus_group_label)?.campus_group_label ?? null,
    });
  }
  for (const f of pinned) {
    if (grouped.has(f.slug)) continue;
    markers.push({
      slug: f.slug,
      kind: 'single',
      lat: f.lat,
      lng: f.lng,
      status: f.status,
      facility_type: normaliseType(f.facility_type),
      first_event_year: f.first_event_year,
      members: [f],
      label: null,
    });
  }
  return markers;
}
