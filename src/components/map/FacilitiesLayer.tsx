import { useEffect, useMemo, useRef } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { Marker } from '../../lib/campus.js';
import type { Palette } from '../../lib/useStatusColours.js';
import { markerImageId, stackMarkerId, markerImagesRegistered, registerMarkerImages } from '../../lib/markerImages.js';
import { visibleInYear } from '../../lib/timeline.js';

export type FacilitiesLayerProps = {
  map: mapboxgl.Map | null;
  markers: Marker[];
  palette: Palette | null;
  hoveredSlug: string | null;
  selectedSlug: string | null;
  year: number;
  onSelect: (slug: string | null) => void;
  onHover: (slug: string | null) => void;
};

const SOURCE = 'facilities';
const PINS = 'facilities-pins';
const RING = 'facilities-ring';

// Fade timing. Mapbox does not transition data-driven paint values, so we tween
// the per-feature opacity number ourselves and push it through setData.
const FADE_MS = 400;
const STAGGER_MS = 40;
const HIDDEN_BELOW = 0.5;

type Fade = { from: number; to: number; start: number };

const reducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** First hit under the cursor that is not faded out. */
function slugOf(e: mapboxgl.MapMouseEvent, isShown: (slug: string) => boolean): string | null {
  const hits = (e as unknown as { features?: Array<{ properties?: Record<string, unknown> | null }> }).features;
  for (const h of hits ?? []) {
    const slug = h.properties?.slug;
    if (typeof slug === 'string' && isShown(slug)) return slug;
  }
  return null;
}

/** A removed map has no style; every call must be skipped. */
function alive(map: mapboxgl.Map): boolean {
  try {
    return !!map.getStyle();
  } catch {
    return false;
  }
}

function hashString(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${h}`;
}

function ringFilter(slugs: Array<string | null>): mapboxgl.ExpressionSpecification {
  const live = slugs.filter((s): s is string => !!s);
  return ['in', ['get', 'slug'], ['literal', live]];
}

export function FacilitiesLayer({
  map, markers, palette, hoveredSlug, selectedSlug, year, onSelect, onHover,
}: FacilitiesLayerProps) {
  const cbs = useRef({ onSelect, onHover });
  cbs.current = { onSelect, onHover };
  const ringSlugs = useRef<Array<string | null>>([]);
  ringSlugs.current = [hoveredSlug, selectedSlug];

  // Only pinned rows are drawn, grouped into stacks by campus_group. Tenants never reach here.
  const geojson = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: markers.map((f) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] },
      properties: {
        slug: f.slug,
        status: f.status,
        icon: f.kind === 'stack'
          ? stackMarkerId(f.status, f.members.length)
          : markerImageId(f.status, f.facility_type),
      },
    })),
  }), [markers]);
  const stackSpecs = useMemo(() => {
    const seen = new Map<string, { status: Marker['status']; count: number }>();
    for (const m of markers) {
      if (m.kind === 'stack') seen.set(`${m.status}-${m.members.length}`, { status: m.status, count: m.members.length });
    }
    return [...seen.values()];
  }, [markers]);
  const hash = useMemo(() => hashString(JSON.stringify(geojson)), [geojson]);

  // Per-facility opacity, tweened by rAF. Starts at the target for the initial
  // year so nothing fades in on load.
  const pinnedBySlug = useMemo(() => {
    const m = new Map<string, Marker>();
    for (const f of markers) m.set(f.slug, f);
    return m;
  }, [markers]);
  const opacity = useRef(new Map<string, number>());
  const fades = useRef(new Map<string, Fade>());
  const raf = useRef(0);
  for (const [slug, f] of pinnedBySlug) {
    if (!opacity.current.has(slug)) opacity.current.set(slug, visibleInYear(f, year) ? 1 : 0);
  }
  const geojsonRef = useRef(geojson);
  geojsonRef.current = geojson;
  const isShown = useRef((slug: string) => (opacity.current.get(slug) ?? 1) >= HIDDEN_BELOW);
  const dataWithOpacity = useRef(() => ({
    ...geojsonRef.current,
    features: geojsonRef.current.features.map((f) => ({
      ...f,
      properties: { ...f.properties, opacity: opacity.current.get(f.properties.slug) ?? 1 },
    })),
  }));
  const mapRef = useRef(map);
  mapRef.current = map;

  useEffect(() => {
    if (!map || !palette) return;
    let disposed = false;
    let appliedHash: string | null = null;
    let appliedColours = '';
    const colourKey = JSON.stringify([palette.status, stackSpecs]);

    // Idempotent and cheap: styledata also fires on paint changes.
    const ensure = () => {
      if (disposed || !alive(map)) return;
      if (!map.isStyleLoaded()) return;

      if (!markerImagesRegistered(map) || appliedColours !== colourKey) {
        registerMarkerImages(map, palette.status, stackSpecs);
        appliedColours = colourKey;
      }

      const source = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      if (!source) {
        map.addSource(SOURCE, { type: 'geojson', data: dataWithOpacity.current() });
        appliedHash = hash;
      } else if (appliedHash !== hash) {
        source.setData(dataWithOpacity.current());
        appliedHash = hash;
      }

      if (!map.getLayer(RING)) {
        map.addLayer({
          id: RING,
          type: 'circle',
          source: SOURCE,
          filter: ringFilter(ringSlugs.current),
          paint: {
            // Soft ring: a faint fill, a blurred edge, a translucent stroke.
            'circle-radius': 20,
            'circle-color': palette.halo.colour,
            'circle-opacity': 0.15,
            'circle-blur': 0.4,
            'circle-stroke-width': 3,
            'circle-stroke-color': palette.halo.colour,
            'circle-stroke-opacity': 0.55,
          },
        });
      }
      if (!map.getLayer(PINS)) {
        map.addLayer({
          id: PINS,
          type: 'symbol',
          source: SOURCE,
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': 1,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: {
            'icon-opacity': ['coalesce', ['get', 'opacity'], 1],
          },
        });
      }
    };

    const onClick = (e: mapboxgl.MapMouseEvent) => {
      if (disposed || !alive(map)) return;
      // Map-level click: a pin selects, the background deselects.
      const features = map.getLayer(PINS) ? map.queryRenderedFeatures(e.point, { layers: [PINS] }) : [];
      cbs.current.onSelect(slugOf({ features } as unknown as mapboxgl.MapMouseEvent, isShown.current));
    };
    const onMove = (e: mapboxgl.MapMouseEvent) => {
      if (disposed || !alive(map)) return;
      const slug = slugOf(e, isShown.current);
      map.getCanvas().style.cursor = slug ? 'pointer' : '';
      cbs.current.onHover(slug);
    };
    const onLeave = () => {
      if (disposed || !alive(map)) return;
      map.getCanvas().style.cursor = '';
      cbs.current.onHover(null);
    };

    ensure();
    map.on('style.load', ensure);
    map.on('styledata', ensure);
    map.on('click', onClick);
    map.on('mousemove', PINS, onMove);
    map.on('mouseleave', PINS, onLeave);

    return () => {
      disposed = true;
      map.off('style.load', ensure);
      map.off('styledata', ensure);
      map.off('click', onClick);
      map.off('mousemove', PINS, onMove);
      map.off('mouseleave', PINS, onLeave);
    };
  }, [map, geojson, hash, palette, stackSpecs]);

  // Hover and selection ring: a filter on a plain layer, no feature-state.
  useEffect(() => {
    if (!map || !alive(map) || !map.getLayer(RING)) return;
    map.setFilter(RING, ringFilter([hoveredSlug, selectedSlug]));
  }, [map, hoveredSlug, selectedSlug]);

  // Year changes: start a staggered fade for every facility whose visibility flipped.
  useEffect(() => {
    const now = performance.now();
    const instant = reducedMotion();
    const changing: Marker[] = [];
    for (const [slug, f] of pinnedBySlug) {
      const to = visibleInYear(f, year) ? 1 : 0;
      const target = fades.current.get(slug)?.to ?? opacity.current.get(slug) ?? to;
      if (target !== to) changing.push(f);
    }
    changing.sort((a, b) => (a.first_event_year ?? 0) - (b.first_event_year ?? 0) || a.slug.localeCompare(b.slug));
    changing.forEach((f, i) => {
      const to = visibleInYear(f, year) ? 1 : 0;
      fades.current.set(f.slug, {
        from: opacity.current.get(f.slug) ?? 1 - to,
        to,
        start: now + (instant ? 0 : i * STAGGER_MS),
      });
    });
    if (fades.current.size === 0 || raf.current) return;

    const tick = () => {
      raf.current = 0;
      const m = mapRef.current;
      const t = performance.now();
      for (const [slug, fd] of fades.current) {
        const p = instant ? 1 : Math.min(1, Math.max(0, (t - fd.start) / FADE_MS));
        const eased = 1 - Math.pow(1 - p, 3);
        opacity.current.set(slug, fd.from + (fd.to - fd.from) * eased);
        if (p >= 1) fades.current.delete(slug);
      }
      if (m && alive(m)) {
        (m.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined)?.setData(dataWithOpacity.current());
      }
      if (fades.current.size > 0) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [year, pinnedBySlug]);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
  }, []);

  return null;
}
