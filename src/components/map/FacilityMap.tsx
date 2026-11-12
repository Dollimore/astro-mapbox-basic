import { useCallback, useEffect, useMemo, useState } from 'react';
import type mapboxgl from 'mapbox-gl';
import { TimeDock } from './TimeDock.js';
import { MapRoot } from './MapRoot.js';
import { StackFanout } from './StackFanout.js';
import { FacilitiesLayer } from './FacilitiesLayer.js';
import { HeadlineBlock } from '../kit/HeadlineBlock.js';
import { CounterStrip } from '../kit/CounterStrip.js';
import { ControlStack, ControlButton } from '../kit/ControlStack.js';
import { LegendCanvas, type LegendItem } from '../kit/LegendCanvas.js';
import { FacilityDetail, STATUS_LABEL } from './FacilityDetail.js';
import { ICON_PATHS, FACILITY_TYPES, FACILITY_TYPE_ICON } from '../kit/iconPaths.js';
import { YEAR_MAX, visibleInYear } from '../../lib/timeline.js';
import { loadFacilities, loadMarkets } from '../../lib/loadData.js';
import { usePalette } from '../../lib/useStatusColours.js';
import { getMode, setMode } from '../../theme/map-style.js';
import { buildMarkers, isStackId } from '../../lib/campus.js';
import { titleCase } from '../../lib/format.js';
import type { Status } from '../../data/schema.js';

// Singapore (103.82, 1.35) and Johor Bahru (103.74, 1.49), midpoint.
const CENTER: [number, number] = [103.78, 1.42];
const ZOOM = 10.15;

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

export function FacilityMap() {
  const facilities = useMemo(() => loadFacilities(), []);
  const markets = useMemo(() => loadMarkets(), []);
  const pinned = useMemo(() => facilities.filter((f) => f.pinned), [facilities]);
  const markers = useMemo(() => buildMarkers(facilities), [facilities]);
  const [map, setMap] = useState<mapboxgl.Map | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [year, setYear] = useState(YEAR_MAX);
  const shown = useMemo(() => pinned.filter((f) => visibleInYear(f, year)).length, [pinned, year]);
  const palette = usePalette();

  const handleReady = useCallback((m: mapboxgl.Map) => {
    setMap(m);
    setDark(getMode() === 'dark');
  }, []);
  // The map is about to be removed: drop it so nothing touches it afterwards.
  const handleTeardown = useCallback(() => {
    setMap(null);
    setHoveredSlug(null);
  }, []);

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
      zoom={ZOOM}
      onReady={handleReady}
      onTeardown={handleTeardown}
      insetLeft={selected ? 'calc(var(--detail-width) + var(--s4))' : '0px'}
    >
      <FacilitiesLayer
        map={map}
        markers={markers}
        palette={palette}
        hoveredSlug={hoveredSlug}
        selectedSlug={selectedSlug}
        year={year}
        onSelect={setSelectedSlug}
        onHover={setHoveredSlug}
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
          {dark ? '☀' : '☾'}
        </ControlButton>
      </ControlStack>

      {palette && <LegendCanvas mode="swatches" title="Status and type" items={legendItems} />}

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
