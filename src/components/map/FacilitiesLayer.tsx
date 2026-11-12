import { useEffect, useRef } from 'react';
import { visibleInYear } from '../../lib/timeline.js';
import type mapboxgl from 'mapbox-gl';
import type { Marker } from '../../lib/campus.js';
import type { Palette } from '../../lib/useStatusColours.js';
import { markerId, registerMarkerImages, stackMarkerId } from '../../lib/markerImages.js';

export type FacilitiesLayerProps = {
  map: mapboxgl.Map | null;
  markers: Marker[];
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
export function FacilitiesLayer({ map, markers, palette, onSelect, onHover, year, selectedSlug }: FacilitiesLayerProps) {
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

    const pinned = markers;
    const stackCounts = [...new Set(markers.filter((m) => m.count > 0).map((m) => m.count))];
    for (const f of pinned) {
      if (!opacity.current.has(f.id)) opacity.current.set(f.id, visibleInYear({ first_event_year: f.year }, yearRef.current) ? 1 : 0);
    }
    const build = () => ({
      type: 'FeatureCollection' as const,
      features: pinned.map((f) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] },
        properties: {
          slug: f.id,
          status: f.status,
          marker: f.count > 0 ? stackMarkerId(f.status, f.count) : markerId(f.status, f.icon),
          opacity: opacity.current.get(f.id) ?? 1,
          sort: f.count > 0 ? 1 : 0,
        },
      })),
    });
    const paletteKey = JSON.stringify(palette.status);

    const ensure = () => {
      if (!alive() || !map.isStyleLoaded()) return;
      if (paletteKey !== lastPalette || !map.hasImage(markerId('operational', 'server'))) {
        registerMarkerImages(map, palette.status, stackCounts);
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
            'symbol-sort-key': ['get', 'sort'],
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
  }, [map, markers, palette]);

  // Selection ring: a soft disc behind the selected marker.
  useEffect(() => {
    if (map && map.getStyle() && map.getLayer(RING)) map.setFilter(RING, ['==', ['get', 'slug'], selectedSlug ?? '']);
  }, [map, selectedSlug, palette]);

  // Fade towards the visibility the year asks for, one facility after another.
  useEffect(() => {
    const pinned = markers;
    const target = (f: Marker) => (visibleInYear({ first_event_year: f.year }, year) ? 1 : 0);
    const changing = pinned
      .filter((f) => target(f) !== (fades.current.get(f.id)?.to ?? opacity.current.get(f.id) ?? 1))
      .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
    if (changing.length === 0) return;
    const now = performance.now();
    changing.forEach((f, i) => {
      fades.current.set(f.id, {
        from: opacity.current.get(f.id) ?? 1,
        to: target(f),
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
  }, [year, markers]);

  return null;
}
