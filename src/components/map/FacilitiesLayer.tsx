import { useEffect, useRef } from 'react';
import { visibleInYear } from '../../lib/timeline.js';
import type mapboxgl from 'mapbox-gl';
import type { Facility } from '../../data/schema.js';
import type { Palette } from '../../lib/useStatusColours.js';
import { iconForType } from '../kit/iconPaths.js';
import { markerId, registerMarkerImages } from '../../lib/markerImages.js';

export type FacilitiesLayerProps = {
  map: mapboxgl.Map | null;
  facilities: Facility[];
  palette: Palette | null;
  onSelect: (slug: string | null) => void;
  onHover: (slug: string | null) => void;
  year: number;
  selectedSlug: string | null;
};

const FADE_MS = 350;
const STAGGER_MS = 40;

const SOURCE = 'facilities';
const LAYER = 'facilities-pins';
const RING = 'facilities-ring';

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h);
}

/**
 * Pins as a symbol layer using canvas-drawn images. Everything is idempotent
 * and guarded: MapRoot can remove the map at any time, and styledata fires on
 * paint changes too, so setData only runs when the data hash changes.
 */
export function FacilitiesLayer({ map, facilities, palette, onSelect, onHover, year, selectedSlug }: FacilitiesLayerProps) {
  const selRef = useRef(selectedSlug);
  selRef.current = selectedSlug;
  const cb = useRef({ onSelect, onHover });
  cb.current = { onSelect, onHover };
  const yearRef = useRef(year);
  yearRef.current = year;
  // Current opacity per slug, and running fades.
  const opacity = useRef(new Map<string, number>());
  const fades = useRef(new Map<string, { from: number; to: number; start: number }>());
  const rafRef = useRef(0);
  const pushRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!map || !palette) return;
    let disposed = false;
    let lastHash = '';
    let lastPalette = '';

    const alive = () => !disposed && !!map.getStyle();

    const pinned = facilities.filter((f) => f.pinned === true);
    for (const f of pinned) {
      if (!opacity.current.has(f.slug)) opacity.current.set(f.slug, visibleInYear(f, yearRef.current) ? 1 : 0);
    }
    const build = () => ({
      type: 'FeatureCollection' as const,
      features: pinned.map((f) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] },
        properties: {
          slug: f.slug,
          status: f.status,
          marker: markerId(f.status, iconForType(f.facility_type)),
          opacity: opacity.current.get(f.slug) ?? 1,
        },
      })),
    });
    const paletteKey = JSON.stringify(palette.status);

    const ensure = () => {
      if (!alive() || !map.isStyleLoaded()) return;
      if (paletteKey !== lastPalette || !map.hasImage(markerId('operational', 'server'))) {
        registerMarkerImages(map, palette.status);
        lastPalette = paletteKey;
      }
      const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      const data = build();
      const dataHash = hash(JSON.stringify(data));
      if (!src) {
        map.addSource(SOURCE, { type: 'geojson', data });
        lastHash = dataHash;
      } else if (lastHash !== dataHash) {
        src.setData(data);
        lastHash = dataHash;
      }
      if (!map.getLayer(RING)) {
        map.addLayer({
          id: RING,
          type: 'circle',
          source: SOURCE,
          filter: ['==', ['get', 'slug'], selRef.current ?? ''],
          paint: {
            'circle-radius': 26,
            'circle-color': palette.ring,
            'circle-opacity': 0.16,
            'circle-stroke-width': 2,
            'circle-stroke-color': palette.ring,
            'circle-stroke-opacity': 0.45,
          },
        });
      }
      if (!map.getLayer(LAYER)) {
        map.addLayer({
          id: LAYER,
          type: 'symbol',
          source: SOURCE,
          layout: {
            'icon-image': ['get', 'marker'],
            'icon-size': 1,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: { 'icon-opacity': ['coalesce', ['get', 'opacity'], 1] },
        });
      }
      document.documentElement.dataset.featuresRendered = String(pinned.length);
    };

    type Hit = { features?: { properties?: Record<string, unknown> | null }[] };
    const firstVisible = (e: mapboxgl.MapMouseEvent): string | null => {
      for (const ft of (e as unknown as Hit).features ?? []) {
        const slug = ft.properties?.slug as string | undefined;
        if (slug && (opacity.current.get(slug) ?? 1) >= 0.5) return slug;
      }
      return null;
    };
    const onClick = (e: mapboxgl.MapMouseEvent) => {
      if (!alive()) return;
      const slug = firstVisible(e);
      if (slug) cb.current.onSelect(slug);
    };
    const onBackground = (e: mapboxgl.MapMouseEvent) => {
      if (!alive() || !map.getLayer(LAYER)) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: [LAYER] });
      if (!hits.some((h) => (opacity.current.get((h as unknown as { properties?: Record<string, unknown> }).properties?.slug as string) ?? 1) >= 0.5)) cb.current.onSelect(null);
    };
    const enter = (e: mapboxgl.MapMouseEvent) => {
      if (!alive()) return;
      map.getCanvas().style.cursor = 'pointer';
      cb.current.onHover(firstVisible(e));
    };
    const leave = () => {
      if (!alive()) return;
      map.getCanvas().style.cursor = '';
      cb.current.onHover(null);
    };

    pushRef.current = () => {
      if (!alive()) return;
      const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      if (!src) return;
      const data = build();
      lastHash = hash(JSON.stringify(data));
      src.setData(data);
    };

    ensure();
    map.on('style.load', ensure);
    map.on('styledata', ensure);
    map.on('click', LAYER, onClick);
    map.on('click', onBackground);
    map.on('mouseenter', LAYER, enter);
    map.on('mouseleave', LAYER, leave);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafRef.current);
      pushRef.current = null;
      // The map may already be removed; off() on a removed map is a no-op.
      try {
        map.off('style.load', ensure);
        map.off('styledata', ensure);
        map.off('click', LAYER, onClick);
        map.off('click', onBackground);
        map.off('mouseenter', LAYER, enter);
        map.off('mouseleave', LAYER, leave);
      } catch {
        /* map already gone */
      }
    };
  }, [map, facilities, palette]);

  // Selection ring: a soft disc behind the selected marker.
  useEffect(() => {
    if (map && map.getStyle() && map.getLayer(RING)) map.setFilter(RING, ['==', ['get', 'slug'], selectedSlug ?? '']);
  }, [map, selectedSlug, palette]);

  // Fade towards the visibility the year asks for, one facility after another.
  useEffect(() => {
    const pinned = facilities.filter((f) => f.pinned === true);
    const changing = pinned
      .filter((f) => (visibleInYear(f, year) ? 1 : 0) !== (fades.current.get(f.slug)?.to ?? opacity.current.get(f.slug) ?? 1))
      .sort((a, b) => (a.first_event_year ?? 0) - (b.first_event_year ?? 0));
    if (changing.length === 0) return;
    const now = performance.now();
    changing.forEach((f, i) => {
      fades.current.set(f.slug, {
        from: opacity.current.get(f.slug) ?? 1,
        to: visibleInYear(f, year) ? 1 : 0,
        start: now + i * STAGGER_MS,
      });
    });
    cancelAnimationFrame(rafRef.current);
    const frame = () => {
      const t = performance.now();
      for (const [slug, fd] of fades.current) {
        const k = Math.min(1, Math.max(0, (t - fd.start) / FADE_MS));
        opacity.current.set(slug, fd.from + (fd.to - fd.from) * k);
        if (k >= 1) fades.current.delete(slug);
      }
      pushRef.current?.();
      if (fades.current.size > 0) rafRef.current = requestAnimationFrame(frame);
    };
    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [year, facilities]);

  return null;
}
