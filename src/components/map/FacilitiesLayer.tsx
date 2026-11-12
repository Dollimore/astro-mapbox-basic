import { useEffect, useRef } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { Marker } from '../../lib/campus.js';
import type { Palette } from '../../lib/useStatusColours.js';
import { markerId, registerMarkerImages, stackMarkerId } from '../../lib/markerImages.js';
import { visibleInYear } from '../../lib/timeline.js';

export type FacilitiesLayerProps = {
  map: mapboxgl.Map | null;
  markers: Marker[];
  palette: Palette | null;
  year: number;
  /** Hover and selection are owned by the parent; every layer renders the same keys. */
  hoveredId: string | null;
  selectedId: string | null;
  /** Only the base map receives pointer events. */
  interactive?: boolean;
  /** Viewport scale for marker size (phones draw them smaller). */
  markerScale?: number;
  onSelect?: (id: string | null) => void;
  onHover?: (id: string | null) => void;
};

const SOURCE = 'facilities';
const LAYER = 'facilities-pins';
const DISC = 'facilities-disc';

const FADE_MS = 350;
const STAGGER_MS = 40;
const HOVER_GROW = 0.14;
const EASE_MS = 110;

type State = { o: number; h: number; s: number };

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return String(h);
}

/**
 * Pins as a symbol layer using canvas-drawn images. Layout properties (icon-size) cannot
 * transition or read feature-state, so every marker has its own clock, advanced frame by
 * frame, and the values ride in the GeoJSON properties.
 */
export function FacilitiesLayer({
  map, markers, palette, year, hoveredId, selectedId, interactive = false, markerScale = 1, onSelect, onHover,
}: FacilitiesLayerProps) {
  const cb = useRef({ onSelect, onHover });
  cb.current = { onSelect, onHover };
  const props = useRef({ year, hoveredId, selectedId, markerScale });
  props.current = { year, hoveredId, selectedId, markerScale };

  const state = useRef(new Map<string, State>());
  const fadeStart = useRef(new Map<string, number>()); // per-marker delay before its opacity moves
  const targetO = useRef(new Map<string, number>());
  const rafRef = useRef(0);
  const kick = useRef<(() => void) | null>(null);
  const pushRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!map || !palette) return;
    let disposed = false;
    let lastHash = '';
    let lastPalette = '';
    let last = performance.now();

    const alive = () => !disposed && !!map.getStyle();
    const stackCounts = [...new Set(markers.filter((m) => m.count > 0).map((m) => m.count))];
    const paletteKey = JSON.stringify(palette.status);

    for (const m of markers) {
      if (!state.current.has(m.id)) {
        state.current.set(m.id, { o: visibleInYear({ first_event_year: m.year }, props.current.year) ? 1 : 0, h: 0, s: 0 });
      }
    }

    const build = (t: number) => ({
      type: 'FeatureCollection' as const,
      features: markers.map((m) => {
        const st = state.current.get(m.id)!;
        const breath = st.h > 0.01 ? 0.5 + 0.5 * Math.sin(t / 380) : 0;
        return {
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [m.lng, m.lat] },
          properties: {
            slug: m.id,
            status: m.status,
            marker: m.count > 0 ? stackMarkerId(m.status, m.count) : markerId(m.status, m.icon),
            opacity: st.o,
            size: (1 + HOVER_GROW * st.h + 0.04 * st.s) * props.current.markerScale,
            disc: st.h * (0.6 + 0.4 * breath),
            sel: st.s * st.o,
            sort: m.count > 0 ? 1 : 0,
            scale: props.current.markerScale,
          },
        };
      }),
    });

    const ensure = () => {
      if (!alive() || !map.isStyleLoaded()) return;
      if (paletteKey !== lastPalette || !map.hasImage(markerId('operational', 'server'))) {
        registerMarkerImages(map, palette.status, stackCounts);
        lastPalette = paletteKey;
      }
      const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      const data = build(performance.now());
      const dataHash = hash(JSON.stringify(data));
      if (!src) {
        map.addSource(SOURCE, { type: 'geojson', data });
        lastHash = dataHash;
      } else if (lastHash !== dataHash) {
        src.setData(data);
        lastHash = dataHash;
      }
      if (!map.getLayer(DISC)) {
        // The soft disc behind a marker: grows with hover, breathes, and doubles as the selection ring.
        map.addLayer({
          id: DISC,
          type: 'circle',
          source: SOURCE,
          paint: {
            'circle-radius': ['*', 26, ['get', 'scale']],
            'circle-color': palette.ring,
            'circle-opacity': ['*', 0.16, ['get', 'disc'], ['get', 'opacity']],
            'circle-stroke-width': 2,
            'circle-stroke-color': palette.ring,
            'circle-stroke-opacity': ['*', 0.5, ['get', 'sel']],
            'circle-pitch-alignment': 'map',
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
            'icon-size': ['get', 'size'],
            'symbol-sort-key': ['get', 'sort'],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: { 'icon-opacity': ['coalesce', ['get', 'opacity'], 1] },
        });
      }
      document.documentElement.dataset.featuresRendered = String(markers.length);
    };

    // One loop for fades, hover and selection clocks.
    const frame = () => {
      if (!alive()) return;
      const now = performance.now();
      const dt = Math.min(now - last, 64);
      last = now;
      let busy = false;
      const k = 1 - Math.exp(-dt / EASE_MS);
      for (const m of markers) {
        const st = state.current.get(m.id)!;
        const tO = targetO.current.get(m.id) ?? st.o;
        const startAt = fadeStart.current.get(m.id) ?? 0;
        if (now >= startAt && st.o !== tO) {
          const step = dt / FADE_MS;
          st.o = tO > st.o ? Math.min(tO, st.o + step) : Math.max(tO, st.o - step);
        }
        if (st.o !== tO) busy = true;
        const tH = props.current.hoveredId === m.id && st.o > 0.5 ? 1 : 0;
        const tS = props.current.selectedId === m.id ? 1 : 0;
        st.h += (tH - st.h) * k;
        st.s += (tS - st.s) * k;
        if (Math.abs(tH - st.h) < 0.005) st.h = tH; else busy = true;
        if (Math.abs(tS - st.s) < 0.005) st.s = tS; else busy = true;
        if (st.h > 0) busy = true; // breathing
      }
      pushRef.current?.();
      rafRef.current = busy ? requestAnimationFrame(frame) : 0;
    };
    kick.current = () => {
      if (!rafRef.current) {
        last = performance.now();
        rafRef.current = requestAnimationFrame(frame);
      }
    };

    pushRef.current = () => {
      if (!alive()) return;
      const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      if (!src) return;
      const data = build(performance.now());
      lastHash = hash(JSON.stringify(data));
      src.setData(data);
    };

    type Hit = { features?: { properties?: Record<string, unknown> | null }[] };
    const firstVisible = (e: mapboxgl.MapMouseEvent): string | null => {
      for (const ft of (e as unknown as Hit).features ?? []) {
        const id = ft.properties?.slug as string | undefined;
        if (id && (state.current.get(id)?.o ?? 1) >= 0.5) return id;
      }
      return null;
    };
    const onClick = (e: mapboxgl.MapMouseEvent) => {
      if (!alive()) return;
      const id = firstVisible(e);
      if (id) cb.current.onSelect?.(id);
    };
    const onBackground = (e: mapboxgl.MapMouseEvent) => {
      if (!alive() || !map.getLayer(LAYER)) return;
      const hits = map.queryRenderedFeatures(e.point, { layers: [LAYER] });
      const any = hits.some((h) => (state.current.get((h as unknown as { properties?: Record<string, unknown> }).properties?.slug as string)?.o ?? 1) >= 0.5);
      if (!any) cb.current.onSelect?.(null);
    };
    const enter = (e: mapboxgl.MapMouseEvent) => {
      if (!alive()) return;
      const id = firstVisible(e);
      map.getCanvas().style.cursor = id ? 'pointer' : '';
      cb.current.onHover?.(id);
    };
    const leave = () => {
      if (!alive()) return;
      map.getCanvas().style.cursor = '';
      cb.current.onHover?.(null);
    };

    ensure();
    map.on('style.load', ensure);
    map.on('styledata', ensure);
    if (interactive) {
      map.on('click', LAYER, onClick);
      map.on('click', onBackground);
      map.on('mousemove', LAYER, enter);
      map.on('mouseleave', LAYER, leave);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      pushRef.current = null;
      kick.current = null;
      try {
        map.off('style.load', ensure);
        map.off('styledata', ensure);
        if (interactive) {
          map.off('click', LAYER, onClick);
          map.off('click', onBackground);
          map.off('mousemove', LAYER, enter);
          map.off('mouseleave', LAYER, leave);
        }
      } catch {
        /* map already gone */
      }
    };
  }, [map, markers, palette, interactive]);

  // Year: set new opacity targets, staggered one arrival after another.
  useEffect(() => {
    const changing = markers
      .filter((m) => (visibleInYear({ first_event_year: m.year }, year) ? 1 : 0) !== (targetO.current.get(m.id) ?? state.current.get(m.id)?.o ?? 1))
      .sort((a, b) => (a.year ?? 0) - (b.year ?? 0));
    const now = performance.now();
    changing.forEach((m, i) => {
      targetO.current.set(m.id, visibleInYear({ first_event_year: m.year }, year) ? 1 : 0);
      fadeStart.current.set(m.id, now + i * STAGGER_MS);
    });
    kick.current?.();
  }, [year, markers, map, palette]);

  // Hover, selection and scale: wake the loop.
  useEffect(() => {
    kick.current?.();
    pushRef.current?.();
  }, [hoveredId, selectedId, markerScale, map, palette]);

  return null;
}
