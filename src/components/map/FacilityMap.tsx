import { useCallback, useEffect, useMemo, useState } from 'react';
import type mapboxgl from 'mapbox-gl';
import { TimeDock } from './TimeDock.js';
import { MapRoot } from './MapRoot.js';
import { FacilitiesLayer } from './FacilitiesLayer.js';
import { HeadlineBlock } from '../kit/HeadlineBlock.js';
import { CounterStrip } from '../kit/CounterStrip.js';
import { ControlStack, ControlButton } from '../kit/ControlStack.js';
import { LegendCanvas, type LegendItem } from '../kit/LegendCanvas.js';
import { DetailSidebar, type DetailTone } from '../kit/DetailSidebar.js';
import { ICON_PATHS, FACILITY_TYPES, FACILITY_TYPE_ICON } from '../kit/iconPaths.js';
import { YEAR_MAX, visibleInYear } from '../../lib/timeline.js';
import { loadFacilities, loadMarkets } from '../../lib/loadData.js';
import { usePalette } from '../../lib/useStatusColours.js';
import { getMode, setMode } from '../../theme/map-style.js';
import { titleCase, formatCoords } from '../../lib/format.js';
import type { Status } from '../../data/schema.js';

const TONE: Record<Status, DetailTone> = {
  operational: 'success',
  under_construction: 'alert',
  planning: 'info',
  announced: 'info',
  decommissioned: 'danger',
};

const STATUS_LABEL: Record<Status, string> = {
  operational: 'Operational',
  under_construction: 'Under construction',
  planning: 'Planning',
  announced: 'Announced',
  decommissioned: 'Decommissioned',
};

// Singapore (103.82, 1.35) and Johor Bahru (103.74, 1.49), midpoint.
const CENTER: [number, number] = [103.78, 1.42];
const ZOOM = 10.15;

function glyphBackground(type: (typeof FACILITY_TYPES)[number]): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>` +
    `<path fill='white' d='${ICON_PATHS[FACILITY_TYPE_ICON[type]]}'/></svg>`;
  return `center / 90% no-repeat url("data:image/svg+xml,${encodeURIComponent(svg)}"), var(--subtle)`;
}

export function FacilityMap() {
  const facilities = useMemo(() => loadFacilities(), []);
  const markets = useMemo(() => loadMarkets(), []);
  const pinned = useMemo(() => facilities.filter((f) => f.pinned), [facilities]);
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
      const f = slug ? pinned.find((p) => p.slug === slug) : null;
      return !!f && !visibleInYear(f, year);
    };
    if (hidden(selectedSlug)) setSelectedSlug(null);
    if (hidden(hoveredSlug)) setHoveredSlug(null);
  }, [pinned, year, selectedSlug, hoveredSlug]);

  const selected = useMemo(
    () => pinned.find((f) => f.slug === selectedSlug) ?? null,
    [pinned, selectedSlug],
  );

  const legendItems: LegendItem[] = [
    ...(palette
      ? (Object.keys(STATUS_LABEL) as Status[]).map((s) => ({
          label: STATUS_LABEL[s],
          colour: palette.status[s],
        }))
      : []),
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
      insetRight={selected ? 'calc(var(--detail-width) + var(--s4))' : '0px'}
    >
      <FacilitiesLayer
        map={map}
        facilities={facilities}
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

      <DetailSidebar
        open={selected !== null}
        eyebrow={selected?.operator}
        title={selected?.name ?? ''}
        badge={selected ? { label: STATUS_LABEL[selected.status], tone: TONE[selected.status] } : undefined}
        meta={
          selected
            ? [
                { label: 'Status', value: STATUS_LABEL[selected.status] },
                { label: 'Type', value: titleCase(selected.facility_type ?? 'unknown') },
                { label: 'Coordinates', value: formatCoords(selected.lat, selected.lng) },
              ]
            : []
        }
        onClose={() => setSelectedSlug(null)}
      />
    </MapRoot>
  );
}
