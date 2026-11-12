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
  /**
   * Only the base map receives pointer events, so only it listens. Every other
   * layer is display-only and renders the hovered key it is given.
   */
  interactive?: boolean;
  /** Multiplies marker, disc and ring size. 1 on wide screens, smaller on phones. */
  markerScale?: number;
};

const SOURCE = 'facilities';
const PINS = 'facilities-pins';
const DISC = 'facilities-disc';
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

// Marker motion. icon-size and icon-image are layout properties: Mapbox will not
// transition them and they cannot read feature-state. So each marker carries its
// own clock and we push the eased numbers through setData, frame by frame.
const HOVER_IN_MS = 180;
const HOVER_OUT_MS = 260;
const RING_IN_MS = 220;
const RING_OUT_MS = 200;
const BREATH_MS = 1800;
const HOVER_GROW = 0.12;

type Tween = { from: number; to: number; start: number; dur: number; value: number };
type Motion = { hover: Tween; sel: Tween; hoverClock: number };

const idle = (): Tween => ({ from: 0, to: 0, start: 0, dur: 0, value: 0 });

function retarget(t: Tween, to: number, now: number, dur: number): boolean {
  if (t.to === to) return false;
  t.from = t.value;
  t.to = to;
  t.start = now;
  t.dur = dur;
  return true;
}

/** Advance one tween; true while it is still moving. */
function step(t: Tween, now: number): boolean {
  if (t.value === t.to) return false;
  const p = t.dur <= 0 ? 1 : Math.min(1, Math.max(0, (now - t.start) / t.dur));
  t.value = t.from + (t.to - t.from) * (1 - Math.pow(1 - p, 3));
  if (p >= 1) t.value = t.to;
  return p < 1;
}

export function FacilitiesLayer({
  map, markers, palette, hoveredSlug, selectedSlug, year, onSelect, onHover, interactive = true, markerScale = 1,
}: FacilitiesLayerProps) {
  const cbs = useRef({ onSelect, onHover });
  cbs.current = { onSelect, onHover };

  // Only pinned rows are drawn, grouped into stacks by campus_group. Tenants never reach here.
  const geojson = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: markers.map((f) => ({
      type: 'Feature' as const,
      geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] },
      properties: {
        slug: f.slug,
        status: f.status,
        // Half the marker's footprint in CSS px: sizes the disc and ring.
        half: (f.kind === 'stack' ? 19 : 14) * markerScale,
        icon: f.kind === 'stack'
          ? stackMarkerId(f.status, f.members.length)
          : markerImageId(f.status, f.facility_type),
      },
    })),
  }), [markers, markerScale]);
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
  const scaleRef = useRef(markerScale);
  scaleRef.current = markerScale;
  const isShown = useRef((slug: string) => (opacity.current.get(slug) ?? 1) >= HIDDEN_BELOW);
  const motion = useRef(new Map<string, Motion>());
  const dataWithOpacity = useRef(() => {
    const now = performance.now();
    const calm = reducedMotion();
    return {
      ...geojsonRef.current,
      features: geojsonRef.current.features.map((f) => {
        const slug = f.properties.slug;
        const m = motion.current.get(slug);
        const h = m?.hover.value ?? 0;
        const breath = m && !calm ? 0.85 + 0.15 * Math.sin(((now - m.hoverClock) / BREATH_MS) * Math.PI * 2) : 1;
        return {
          ...f,
          properties: {
            ...f.properties,
            opacity: opacity.current.get(slug) ?? 1,
            scale: (1 + HOVER_GROW * h) * scaleRef.current,
            disc: h * breath,
            ring: m?.sel.value ?? 0,
          },
        };
      }),
    };
  });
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

      const opacityOf: mapboxgl.ExpressionSpecification = ['coalesce', ['get', 'opacity'], 1];
      // Hover: a soft disc behind the marker that breathes. Neutral colour.
      if (!map.getLayer(DISC)) {
        map.addLayer({
          id: DISC,
          type: 'circle',
          source: SOURCE,
          paint: {
            'circle-radius': ['+', ['get', 'half'], ['*', 9, ['coalesce', ['get', 'disc'], 0]]],
            'circle-color': palette.accent,
            'circle-opacity': ['*', 0.22, ['coalesce', ['get', 'disc'], 0], opacityOf],
            'circle-blur': 0.7,
            'circle-pitch-alignment': 'viewport',
          },
        });
      }
      // Selection: a ring that eases in around the marker.
      if (!map.getLayer(RING)) {
        map.addLayer({
          id: RING,
          type: 'circle',
          source: SOURCE,
          paint: {
            'circle-radius': ['+', ['get', 'half'], 4, ['*', 5, ['-', 1, ['coalesce', ['get', 'ring'], 0]]]],
            'circle-color': palette.accent,
            'circle-opacity': 0,
            'circle-stroke-width': 2,
            'circle-stroke-color': palette.accent,
            'circle-stroke-opacity': ['*', 0.9, ['coalesce', ['get', 'ring'], 0], opacityOf],
            'circle-pitch-alignment': 'viewport',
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
            'icon-size': ['coalesce', ['get', 'scale'], 1],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: {
            'icon-opacity': opacityOf,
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
    if (interactive) {
      map.on('click', onClick);
      map.on('mousemove', PINS, onMove);
      map.on('mouseleave', PINS, onLeave);
    }

    return () => {
      disposed = true;
      map.off('style.load', ensure);
      map.off('styledata', ensure);
      map.off('click', onClick);
      map.off('mousemove', PINS, onMove);
      map.off('mouseleave', PINS, onLeave);
    };
  }, [map, geojson, hash, palette, stackSpecs, interactive]);

  // One loop drives year fades and marker motion. Each marker has its own
  // tweens, so leaving one marker for another lets the first finish shrinking.
  const tick = useRef<() => void>(() => {});
  const kick = useRef(() => {
    if (!raf.current) raf.current = requestAnimationFrame(() => tick.current());
  });
  tick.current = () => {
    raf.current = 0;
    const now = performance.now();
    const calm = reducedMotion();
    let busy = false;

    for (const [slug, fd] of fades.current) {
      const p = calm ? 1 : Math.min(1, Math.max(0, (now - fd.start) / FADE_MS));
      opacity.current.set(slug, fd.from + (fd.to - fd.from) * (1 - Math.pow(1 - p, 3)));
      if (p >= 1) fades.current.delete(slug);
    }
    if (fades.current.size > 0) busy = true;

    for (const [slug, m] of motion.current) {
      const a = step(m.hover, now);
      const b = step(m.sel, now);
      // A hovered marker keeps breathing until the pointer leaves it.
      const breathing = m.hover.to === 1 && !calm;
      if (a || b || breathing) busy = true;
      else if (m.hover.value === 0 && m.sel.value === 0) motion.current.delete(slug);
    }

    const m = mapRef.current;
    if (m && alive(m)) {
      (m.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined)?.setData(dataWithOpacity.current());
    }
    if (busy) kick.current();
  };

  // Hover and selection are owned by the parent. Retarget every marker's clock.
  useEffect(() => {
    const now = performance.now();
    const calm = reducedMotion();
    for (const slug of [hoveredSlug, selectedSlug]) {
      if (slug && !motion.current.has(slug)) {
        motion.current.set(slug, { hover: idle(), sel: idle(), hoverClock: now });
      }
    }
    let changed = false;
    for (const [slug, m] of motion.current) {
      const h = slug === hoveredSlug ? 1 : 0;
      if (h === 1 && m.hover.to === 0) m.hoverClock = now;
      if (retarget(m.hover, h, now, calm ? 0 : h ? HOVER_IN_MS : HOVER_OUT_MS)) changed = true;
      const s = slug === selectedSlug ? 1 : 0;
      if (retarget(m.sel, s, now, calm ? 0 : s ? RING_IN_MS : RING_OUT_MS)) changed = true;
    }
    if (changed) kick.current();
  }, [hoveredSlug, selectedSlug]);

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
    if (fades.current.size > 0) kick.current();
  }, [year, pinnedBySlug]);

  // A map that arrives late (or a rebuilt source) must pick up the current motion.
  useEffect(() => {
    if (map && motion.current.size > 0) kick.current();
  }, [map]);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
  }, []);

  return null;
}
