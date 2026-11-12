import { useEffect, useMemo, useRef } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { Facility } from '../../data/schema.js';
import type { Palette } from '../../lib/useStatusColours.js';
import { markerImageId, markerImagesRegistered, registerMarkerImages } from '../../lib/markerImages.js';
import { normaliseType } from '../kit/iconPaths.js';

export type FacilitiesLayerProps = {
  map: mapboxgl.Map | null;
  facilities: Facility[];
  palette: Palette | null;
  hoveredSlug: string | null;
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
  onHover: (slug: string | null) => void;
};

const SOURCE = 'facilities';
const PINS = 'facilities-pins';
const RING = 'facilities-ring';

function slugOf(e: mapboxgl.MapMouseEvent): string | null {
  const hits = (e as unknown as { features?: Array<{ properties?: Record<string, unknown> | null }> }).features;
  const slug = hits?.[0]?.properties?.slug;
  return typeof slug === 'string' ? slug : null;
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
  map, facilities, palette, hoveredSlug, selectedSlug, onSelect, onHover,
}: FacilitiesLayerProps) {
  const cbs = useRef({ onSelect, onHover });
  cbs.current = { onSelect, onHover };
  const ringSlugs = useRef<Array<string | null>>([]);
  ringSlugs.current = [hoveredSlug, selectedSlug];

  // Only pinned rows are drawn. Tenants are nested records and never reach here.
  const geojson = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: facilities
      .filter((f) => f.pinned)
      .map((f) => ({
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] },
        properties: {
          slug: f.slug,
          status: f.status,
          icon: markerImageId(f.status, normaliseType(f.facility_type)),
        },
      })),
  }), [facilities]);
  const hash = useMemo(() => hashString(JSON.stringify(geojson)), [geojson]);

  useEffect(() => {
    if (!map || !palette) return;
    let disposed = false;
    let appliedHash: string | null = null;
    let appliedColours = '';
    const colourKey = JSON.stringify(palette.status);

    // Idempotent and cheap: styledata also fires on paint changes.
    const ensure = () => {
      if (disposed || !alive(map)) return;
      if (!map.isStyleLoaded()) return;

      if (!markerImagesRegistered(map) || appliedColours !== colourKey) {
        registerMarkerImages(map, palette.status);
        appliedColours = colourKey;
      }

      const source = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      if (!source) {
        map.addSource(SOURCE, { type: 'geojson', data: geojson });
        appliedHash = hash;
      } else if (appliedHash !== hash) {
        source.setData(geojson);
        appliedHash = hash;
      }

      if (!map.getLayer(RING)) {
        map.addLayer({
          id: RING,
          type: 'circle',
          source: SOURCE,
          filter: ringFilter(ringSlugs.current),
          paint: {
            'circle-radius': 20,
            'circle-color': 'transparent',
            'circle-stroke-width': 3,
            'circle-stroke-color': palette.halo.colour,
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
        });
      }
    };

    const onClick = (e: mapboxgl.MapMouseEvent) => {
      if (disposed || !alive(map)) return;
      const slug = slugOf(e);
      if (slug) cbs.current.onSelect(slug);
    };
    const onMove = (e: mapboxgl.MapMouseEvent) => {
      if (disposed || !alive(map)) return;
      map.getCanvas().style.cursor = 'pointer';
      cbs.current.onHover(slugOf(e));
    };
    const onLeave = () => {
      if (disposed || !alive(map)) return;
      map.getCanvas().style.cursor = '';
      cbs.current.onHover(null);
    };

    ensure();
    map.on('style.load', ensure);
    map.on('styledata', ensure);
    map.on('click', PINS, onClick);
    map.on('mousemove', PINS, onMove);
    map.on('mouseleave', PINS, onLeave);

    return () => {
      disposed = true;
      map.off('style.load', ensure);
      map.off('styledata', ensure);
      map.off('click', PINS, onClick);
      map.off('mousemove', PINS, onMove);
      map.off('mouseleave', PINS, onLeave);
    };
  }, [map, geojson, hash, palette]);

  // Hover and selection ring: a filter on a plain layer, no feature-state.
  useEffect(() => {
    if (!map || !alive(map) || !map.getLayer(RING)) return;
    map.setFilter(RING, ringFilter([hoveredSlug, selectedSlug]));
  }, [map, hoveredSlug, selectedSlug]);

  return null;
}
