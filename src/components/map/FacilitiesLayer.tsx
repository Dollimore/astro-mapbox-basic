import { useEffect, useRef } from 'react';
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
};

const SOURCE = 'facilities';
const LAYER = 'facilities-pins';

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
export function FacilitiesLayer({ map, facilities, palette, onSelect, onHover }: FacilitiesLayerProps) {
  const cb = useRef({ onSelect, onHover });
  cb.current = { onSelect, onHover };

  useEffect(() => {
    if (!map || !palette) return;
    let disposed = false;
    let lastHash = '';
    let lastPalette = '';

    const alive = () => !disposed && !!map.getStyle();

    const geojson = {
      type: 'FeatureCollection' as const,
      features: facilities
        .filter((f) => f.pinned === true)
        .map((f) => ({
          type: 'Feature' as const,
          geometry: { type: 'Point' as const, coordinates: [f.lng, f.lat] },
          properties: { slug: f.slug, status: f.status, marker: markerId(f.status, iconForType(f.facility_type)) },
        })),
    };
    const dataHash = hash(JSON.stringify(geojson));
    const paletteKey = JSON.stringify(palette.status);

    const ensure = () => {
      if (!alive() || !map.isStyleLoaded()) return;
      if (paletteKey !== lastPalette || !map.hasImage(markerId('operational', 'server'))) {
        registerMarkerImages(map, palette.status);
        lastPalette = paletteKey;
      }
      const src = map.getSource(SOURCE) as mapboxgl.GeoJSONSource | undefined;
      if (!src) {
        map.addSource(SOURCE, { type: 'geojson', data: geojson });
        lastHash = dataHash;
      } else if (lastHash !== dataHash) {
        src.setData(geojson);
        lastHash = dataHash;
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
        });
      }
      document.documentElement.dataset.featuresRendered = String(geojson.features.length);
    };

    type Hit = { features?: { properties?: Record<string, unknown> | null }[] };
    const onClick = (e: mapboxgl.MapMouseEvent) => {
      if (!alive()) return;
      const slug = (e as unknown as Hit).features?.[0]?.properties?.slug as string | undefined;
      if (slug) cb.current.onSelect(slug);
    };
    const onBackground = (e: mapboxgl.MapMouseEvent) => {
      if (!alive() || !map.getLayer(LAYER)) return;
      if (map.queryRenderedFeatures(e.point, { layers: [LAYER] }).length === 0) cb.current.onSelect(null);
    };
    const enter = (e: mapboxgl.MapMouseEvent) => {
      if (!alive()) return;
      map.getCanvas().style.cursor = 'pointer';
      cb.current.onHover(((e as unknown as Hit).features?.[0]?.properties?.slug as string) ?? null);
    };
    const leave = () => {
      if (!alive()) return;
      map.getCanvas().style.cursor = '';
      cb.current.onHover(null);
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

  return null;
}
