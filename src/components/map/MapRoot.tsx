import { useEffect, useRef, useState, type ReactNode } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { getMapboxToken } from '../../lib/mapbox.js';
import { BASEMAP_STYLE, BASEMAP_STYLE_DARK, THEME_MS, getMode, type Mode } from '../../theme/map-style.js';
import './MapRoot.css';

export type MapPair = { light: mapboxgl.Map; dark: mapboxgl.Map };

export type MapRootProps = {
  center?: [number, number];
  zoom?: number;
  children?: ReactNode;
  /** Both maps are loaded. */
  onReady?: (maps: MapPair) => void;
  /** Fires just before the maps are removed, so children can drop work and references. */
  onTeardown?: () => void;
  insetLeft?: string;
  insetRight?: string;
};

/**
 * Two maps for the life of the page, stacked: light underneath, dark on top.
 * A theme change cross-fades the dark map's opacity. map.setStyle is never
 * used: it drops every marker for a moment and flashes.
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
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const teardownRef = useRef(onTeardown);
  teardownRef.current = onTeardown;
  const [error, setError] = useState<string | null>(null);
  const [mode, setModeState] = useState<Mode>('light');
  // No fade on first paint: a page that loads in dark mode should not animate in.
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    setModeState(getMode());
    const arm = requestAnimationFrame(() => requestAnimationFrame(() => setArmed(true)));
    const observer = new MutationObserver(() => setModeState(getMode()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
    return () => { observer.disconnect(); cancelAnimationFrame(arm); };
  }, []);

  useEffect(() => {
    if (!lightEl.current || !darkEl.current) return;
    let light: mapboxgl.Map | null = null;
    let dark: mapboxgl.Map | null = null;
    try {
      mapboxgl.accessToken = getMapboxToken();
      light = new mapboxgl.Map({ container: lightEl.current, style: BASEMAP_STYLE, center, zoom, attributionControl: true });
      dark = new mapboxgl.Map({
        container: darkEl.current,
        style: BASEMAP_STYLE_DARK,
        center,
        zoom,
        interactive: false,
        attributionControl: false,
      });
    } catch (err) {
      setError((err as Error).message);
      return;
    }
    const l = light;
    const d = dark;
    // The dark map follows the light map's camera.
    const sync = () => {
      if (!d.getStyle()) return;
      d.jumpTo({ center: l.getCenter(), zoom: l.getZoom(), bearing: l.getBearing(), pitch: l.getPitch() });
    };
    l.on('move', sync);

    let loaded = 0;
    const done = () => {
      loaded += 1;
      if (loaded < 2) return;
      document.documentElement.dataset.mapReady = 'true';
      readyRef.current?.({ light: l, dark: d });
    };
    l.on('load', done);
    d.on('load', done);
    l.on('error', (e) => setError(e.error?.message ?? 'Map failed to load.'));

    const onResize = () => { l.resize(); d.resize(); };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      document.documentElement.removeAttribute('data-map-ready');
      teardownRef.current?.();
      l.remove();
      d.remove();
    };
  }, []);

  return (
    <div className="map-root" data-testid="map-root" data-mode-shown={mode}>
      <div ref={lightEl} className="map-root__canvas" data-testid="map-canvas" />
      <div
        ref={darkEl}
        className="map-root__canvas map-root__dark"
        data-testid="map-canvas-dark"
        style={{ opacity: mode === 'dark' ? 1 : 0, transitionDuration: armed ? `${THEME_MS}ms` : '0ms' }}
      />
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
