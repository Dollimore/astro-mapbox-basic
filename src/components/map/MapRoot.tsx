import { useEffect, useRef, useState, type ReactNode } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { getMapboxToken } from '../../lib/mapbox.js';
import { basemapFor, getMode, THEME_MS, type Mode } from '../../theme/map-style.js';
import './MapRoot.css';

export type MapPair = { light: mapboxgl.Map; dark: mapboxgl.Map };

export type MapRootProps = {
  center?: [number, number];
  zoom?: number;
  children?: ReactNode;
  /** Both maps are loaded. `light` is the base: the only one that takes pointer events. */
  onReady?: (maps: MapPair) => void;
  /** Fires just before the maps are removed on unmount. */
  onTeardown?: (maps: MapPair) => void;
  /** CSS length the left-anchored chrome should clear, e.g. an open sidebar. */
  insetLeft?: string;
  /** CSS length the right-anchored chrome should clear. */
  insetRight?: string;
};

/**
 * Two maps live for the whole page, stacked: light underneath (the base, it
 * takes every pointer event), dark on top with pointer-events off and its
 * camera slaved to the base. A theme change is an opacity transition on the
 * dark layer. map.setStyle is never used: it drops every marker for a moment
 * and flashes. The veil is the dark map itself, so it covers the map area only
 * and the chrome above it never participates.
 */
export function MapRoot({
  center = [103.82, 1.35],
  zoom = 10.5,
  children,
  onReady,
  onTeardown,
  insetLeft = '0px',
  insetRight = '0px',
}: MapRootProps) {
  const lightEl = useRef<HTMLDivElement>(null);
  const darkEl = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setModeState] = useState<Mode>('light');
  // No fade for the mode the page loaded in: only changes after that animate.
  const [armed, setArmed] = useState(false);
  const cbs = useRef({ onReady, onTeardown });
  cbs.current = { onReady, onTeardown };

  // Track [data-mode]; the toggle (and the pre-paint script) write it.
  useEffect(() => {
    setModeState(getMode());
    const observer = new MutationObserver(() => setModeState(getMode()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-mode'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!lightEl.current || !darkEl.current) return;
    let pair: MapPair | null = null;
    let disposed = false;
    let raf = 0;
    try {
      mapboxgl.accessToken = getMapboxToken();
      const light = new mapboxgl.Map({
        container: lightEl.current,
        style: basemapFor('light'),
        center,
        zoom,
        attributionControl: true,
      });
      const dark = new mapboxgl.Map({
        container: darkEl.current,
        style: basemapFor('dark'),
        center,
        zoom,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
      });
      pair = { light, dark };

      // The dark map follows the base's camera, frame for frame.
      const follow = () =>
        dark.jumpTo({
          center: light.getCenter(),
          zoom: light.getZoom(),
          bearing: light.getBearing(),
          pitch: light.getPitch(),
        });
      light.on('move', follow);
      light.on('resize', () => dark.resize());

      let loaded = 0;
      const onLoad = () => {
        if (++loaded < 2 || disposed) return;
        document.documentElement.dataset.mapReady = 'true';
        follow();
        cbs.current.onReady?.(pair!);
        raf = requestAnimationFrame(() => setArmed(true));
      };
      light.on('load', onLoad);
      dark.on('load', onLoad);
      light.on('error', (e) => setError(e.error?.message ?? 'Map failed to load.'));
      dark.on('error', (e) => setError(e.error?.message ?? 'Map failed to load.'));
    } catch (err) {
      setError((err as Error).message);
    }

    const onResize = () => pair?.light.resize();
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      document.documentElement.removeAttribute('data-map-ready');
      if (pair) {
        cbs.current.onTeardown?.(pair);
        pair.dark.remove();
        pair.light.remove();
      }
    };
    // Mounted once for the life of the page; mode changes never rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="map-root" data-testid="map-root">
      <div
        className="map-root__stack"
        style={{ ['--theme-ms' as string]: `${THEME_MS}ms` }}
      >
        <div ref={lightEl} className="map-root__canvas" data-testid="map-canvas" />
        <div
          ref={darkEl}
          className="map-root__canvas map-root__canvas--dark"
          data-testid="map-canvas-dark"
          data-visible={mode === 'dark'}
          data-armed={armed}
          aria-hidden="true"
        />
      </div>
      {error && (
        <div className="map-root__error" data-testid="map-error" role="alert">
          {error}
        </div>
      )}
      <div
        className="map-root__chrome"
        style={{
          ['--chrome-inset-left' as string]: insetLeft,
          ['--chrome-inset-right' as string]: insetRight,
        }}
      >
        {children}
      </div>
    </div>
  );
}
