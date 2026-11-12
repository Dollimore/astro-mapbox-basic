import { useCallback, useEffect, useMemo, useState } from 'react';
import { TimeDock } from './TimeDock.js';
import { MapRoot, type MapPair } from './MapRoot.js';
import { StackFanout } from './StackFanout.js';
import { FacilitiesLayer } from './FacilitiesLayer.js';
import { HeadlineBlock } from '../kit/HeadlineBlock.js';
import { CounterStrip } from '../kit/CounterStrip.js';
import { ControlStack, ControlButton } from '../kit/ControlStack.js';
import { LegendCanvas, type LegendItem } from '../kit/LegendCanvas.js';
import { LegendToggle } from './LegendToggle.js';
import { FacilityDetail, STATUS_LABEL } from './FacilityDetail.js';
import { ICON_PATHS, FACILITY_TYPES, FACILITY_TYPE_ICON } from '../kit/iconPaths.js';
import { YEAR_MAX, visibleInYear } from '../../lib/timeline.js';
import { loadFacilities, loadMarkets } from '../../lib/loadData.js';
import { usePalette, usePalettes } from '../../lib/useStatusColours.js';
import { getMode, setMode } from '../../theme/map-style.js';
import { isNarrowNow, useNarrow } from '../../lib/useNarrow.js';
import { buildMarkers, isStackId } from '../../lib/campus.js';
import { titleCase } from '../../lib/format.js';
import type { Status } from '../../data/schema.js';

// Singapore (103.82, 1.35) and Johor Bahru (103.74, 1.49), midpoint.
const CENTER: [number, number] = [103.78, 1.42];
const ZOOM = 10.15;
const ZOOM_NARROW = 9.15;
const MARKER_SCALE_NARROW = 0.8;
/** Breathing room between the camera's usable area and the chrome around it. */
const CAMERA_GAP = 16;

function glyphBackground(type: (typeof FACILITY_TYPES)[number]): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>` +
    `<path fill='white' d='${ICON_PATHS[FACILITY_TYPE_ICON[type]]}'/></svg>`;
  return `center / 90% no-repeat url("data:image/svg+xml,${encodeURIComponent(svg)}"), var(--subtle)`;
}

function stackBackground(colour: string): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>` +
    `<rect x='9' y='2' width='13' height='13' rx='3' fill='${colour}' fill-opacity='0.55'/>` +
    `<rect x='2' y='8' width='14' height='14' rx='3' fill='${colour}'/>` +
    `<circle cx='18' cy='7' r='5' fill='black'/></svg>`;
  return `center / 120% no-repeat url("data:image/svg+xml,${encodeURIComponent(svg)}"), transparent`;
}

/** Shows the mode a click switches to: sun while dark, moon while light. */
function ThemeGlyph({ dark }: { dark: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
         strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {dark ? (
        <>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </>
      ) : (
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      )}
    </svg>
  );
}

export function FacilityMap() {
  const facilities = useMemo(() => loadFacilities(), []);
  const markets = useMemo(() => loadMarkets(), []);
  const pinned = useMemo(() => facilities.filter((f) => f.pinned), [facilities]);
  const markers = useMemo(() => buildMarkers(facilities), [facilities]);
  const [maps, setMaps] = useState<MapPair | null>(null);
  const map = maps?.light ?? null; // the base map: pointer events, camera, projections
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [year, setYear] = useState(YEAR_MAX);
  const shown = useMemo(() => pinned.filter((f) => visibleInYear(f, year)).length, [pinned, year]);
  const palette = usePalette();
  const palettes = usePalettes();
  const narrow = useNarrow();
  const markerScale = narrow ? MARKER_SCALE_NARROW : 1;
  const [legendOpen, setLegendOpen] = useState(false);
  // Read during render, once, for the map's initial camera. MapRoot ignores later changes.
  const initialZoom = isNarrowNow() ? ZOOM_NARROW : ZOOM;

  const handleReady = useCallback((m: MapPair) => setMaps(m), []);

  // Pick up the mode the pre-paint script resolved (stored choice, else the system's).
  useEffect(() => setDark(getMode() === 'dark'), []);
  // The map is about to be removed: drop it so nothing touches it afterwards.
  const handleTeardown = useCallback(() => {
    setMaps(null);
    setHoveredSlug(null);
  }, []);

  // Narrow: pad the camera so the markets sit between the headline and the dock.
  useEffect(() => {
    if (!maps) return;
    const pair = [maps.light, maps.dark];
    const apply = () => {
      let top = 0;
      let bottom = 0;
      if (narrow) {
        const head = document.querySelector('[data-testid="headline-block"]')?.getBoundingClientRect();
        const dock = document.querySelector('[data-testid="time-dock"]')?.getBoundingClientRect();
        if (head) top = Math.ceil(head.bottom + CAMERA_GAP);
        if (dock) bottom = Math.ceil(window.innerHeight - dock.top + CAMERA_GAP);
        // Never pad away the whole map.
        const max = Math.floor(window.innerHeight * 0.4);
        top = Math.min(top, max);
        bottom = Math.min(bottom, max);
      }
      for (const m of pair) {
        try { m.setPadding({ top, bottom, left: 0, right: 0 }); } catch { /* map removed */ }
      }
    };
    apply();
    const ro = new ResizeObserver(apply);
    for (const id of ['headline-block', 'time-dock']) {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (el) ro.observe(el);
    }
    window.addEventListener('resize', apply);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', apply);
    };
  }, [maps, narrow]);

  // Test hook: ?e2e exposes the base map so a spec can project coordinates to pixels.
  useEffect(() => {
    if (!maps || !new URLSearchParams(window.location.search).has('e2e')) return;
    (window as unknown as { __map?: unknown }).__map = maps.light;
  }, [maps]);

  const toggleMode = useCallback(() => {
    const next = getMode() === 'dark' ? 'light' : 'dark';
    setMode(next);
    setDark(next === 'dark');
  }, []);

  // A facility that has faded out can no longer be selected or hovered.
  useEffect(() => {
    const hidden = (slug: string | null) => {
      const f = slug ? (markers.find((m) => m.slug === slug) ?? pinned.find((p) => p.slug === slug)) : null;
      return !!f && !visibleInYear(f, year);
    };
    if (hidden(selectedSlug)) setSelectedSlug(null);
    if (hidden(hoveredSlug)) setHoveredSlug(null);
  }, [pinned, markers, year, selectedSlug, hoveredSlug]);

  const selected = useMemo(
    () => pinned.find((f) => f.slug === selectedSlug) ?? null,
    [pinned, selectedSlug],
  );

  const openStack = useMemo(
    () => (isStackId(selectedSlug) ? markers.find((m) => m.slug === selectedSlug) ?? null : null),
    [markers, selectedSlug],
  );
  const closeStack = useCallback(() => setSelectedSlug(null), []);

  const legendItems: LegendItem[] = [
    ...(palette
      ? (Object.keys(STATUS_LABEL) as Status[]).map((s) => ({
          label: STATUS_LABEL[s],
          colour: palette.status[s],
        }))
      : []),
    ...(palette ? [{ label: 'Campus stack (count, best status)', colour: stackBackground(palette.status.operational) }] : []),
    ...FACILITY_TYPES.filter((t) => t !== 'unknown').map((t) => ({
      label: titleCase(t),
      colour: glyphBackground(t),
    })),
  ];

  return (
    <MapRoot
      center={CENTER}
      zoom={initialZoom}
      onReady={handleReady}
      onTeardown={handleTeardown}
      insetLeft={selected ? 'calc(var(--detail-width) + var(--s4))' : '0px'}
    >
      {/* Hover and selection are owned here. Only the base map takes pointer
          events; the dark map renders the very same keys. */}
      <FacilitiesLayer
        map={maps?.light ?? null}
        markers={markers}
        palette={palettes?.light ?? null}
        hoveredSlug={hoveredSlug}
        selectedSlug={selectedSlug}
        year={year}
        onSelect={setSelectedSlug}
        onHover={setHoveredSlug}
        markerScale={markerScale}
      />
      <FacilitiesLayer
        map={maps?.dark ?? null}
        markers={markers}
        palette={palettes?.dark ?? null}
        hoveredSlug={hoveredSlug}
        selectedSlug={selectedSlug}
        year={year}
        onSelect={setSelectedSlug}
        onHover={setHoveredSlug}
        interactive={false}
        markerScale={markerScale}
      />

      <HeadlineBlock title="Data centres" subline="Singapore and Johor" live>
        <CounterStrip
          primary={{ label: 'facilities', value: pinned.length }}
          secondary={[
            { label: 'operational', value: pinned.filter((f) => f.status === 'operational').length },
          ]}
        />
      </HeadlineBlock>

      <ControlStack>
        <ControlButton label="Zoom in" onClick={() => map?.zoomIn()}>+</ControlButton>
        <ControlButton label="Zoom out" onClick={() => map?.zoomOut()}>−</ControlButton>
        <ControlButton
          label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={toggleMode}
        >
          <ThemeGlyph dark={dark} />
        </ControlButton>
      </ControlStack>

      {palette && <LegendToggle open={legendOpen} onToggle={() => setLegendOpen((o) => !o)} />}
      {palette && (
        <div id="legend-slot" className="legend-slot" data-open={legendOpen}>
          <LegendCanvas mode="swatches" title="Status and type" items={legendItems} />
        </div>
      )}

      <TimeDock year={year} onYearChange={setYear} shown={shown} total={pinned.length} facilities={facilities} markets={markets} />

      <StackFanout
        map={map}
        stack={openStack}
        year={year}
        onPick={setSelectedSlug}
        onClose={closeStack}
      />

      <FacilityDetail facility={selected} all={facilities} onClose={() => setSelectedSlug(null)} />
    </MapRoot>
  );
}
