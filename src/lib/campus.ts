import type { Facility, Status } from '../data/schema.js';
import { iconForType, type IconName } from '../components/kit/iconPaths.js';

export const STATUS_RANK: Status[] = ['operational', 'under_construction', 'planning', 'announced', 'decommissioned'];

export type Marker = {
  /** Facility slug, or `stack:<campus_group>`. */
  id: string;
  lng: number;
  lat: number;
  status: Status;
  icon: IconName;
  /** Earliest first_event_year among members, or null. */
  year: number | null;
  /** Member count when this is a stack, otherwise 0. */
  count: number;
  members: Facility[];
};

export const isStack = (id: string | null | undefined): id is string => !!id && id.startsWith('stack:');

/**
 * Group pinned facilities that share the same non-null campus_group. A group of one is
 * not a group. Never groups on coordinates or campus_name.
 */
export function buildMarkers(facilities: Facility[]): Marker[] {
  const pinned = facilities.filter((f) => f.pinned === true);
  const byGroup = new Map<string, Facility[]>();
  for (const f of pinned) {
    if (f.campus_group) byGroup.set(f.campus_group, [...(byGroup.get(f.campus_group) ?? []), f]);
  }
  const markers: Marker[] = [];
  for (const f of pinned) {
    const group = f.campus_group ? byGroup.get(f.campus_group) : undefined;
    if (group && group.length >= 2) continue;
    markers.push({ id: f.slug, lng: f.lng, lat: f.lat, status: f.status, icon: iconForType(f.facility_type), year: f.first_event_year, count: 0, members: [f] });
  }
  for (const [key, members] of byGroup) {
    if (members.length < 2) continue;
    const years = members.map((m) => m.first_event_year).filter((y): y is number => y != null);
    const best = [...members].sort((a, b) => STATUS_RANK.indexOf(a.status) - STATUS_RANK.indexOf(b.status))[0];
    markers.push({
      id: `stack:${key}`,
      lng: members.reduce((s, m) => s + m.lng, 0) / members.length,
      lat: members.reduce((s, m) => s + m.lat, 0) / members.length,
      status: best.status,
      icon: iconForType(best.facility_type),
      year: years.length ? Math.min(...years) : null,
      count: members.length,
      members,
    });
  }
  return markers;
}
