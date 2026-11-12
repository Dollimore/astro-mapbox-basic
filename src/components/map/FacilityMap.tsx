import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapRoot, type MapPair } from './MapRoot.js';
import { FacilitiesLayer } from './FacilitiesLayer.js';
import { HeadlineBlock } from '../kit/HeadlineBlock.js';
import { CounterStrip } from '../kit/CounterStrip.js';
import { ControlStack, ControlButton } from '../kit/ControlStack.js';
import { LegendCanvas } from '../kit/LegendCanvas.js';
import { DetailSidebar } from '../kit/DetailSidebar.js';
import { StackFanout } from './StackFanout.js';
import { buildMarkers, isStack } from '../../lib/campus.js';
import { FacilityDetail } from './FacilityDetail.js';
import { TimeDock, type MarketBlock } from './TimeDock.js';
import { checkAgainstRollups, liveMw, pipelineMw } from '../../lib/capacity.js';
import { visibleInYear, YEAR_MAX, YEAR_MIN } from '../../lib/timeline.js';
import { isNarrowNow, useNarrow } from '../../lib/useNarrow.js';
import { loadFacilities, loadMarkets } from '../../lib/loadData.js';
import { usePalette, usePalettes } from '../../lib/useStatusColours.js';
import { glyphDataUri } from '../../lib/markerImages.js';
import { getMode, setMode } from '../../theme/map-style.js';

const CENTRE: [number, number] = [103.78, 1.42];
const ZOOM_NARROW = 9.15;
const ZOOM_WIDE = 10.15;

export function FacilityMap() {
  const facilities = useMemo(() => loadFacilities(), []);
  const markets = useMemo(() => loadMarkets(), []);
  const markers = useMemo(() => buildMarkers(facilities), [facilities]);
  const pinned = useMemo(() => facilities.filter((f) => f.pinned === true), [facilities]);
  const [maps, setMaps] = useState<MapPair | null>(null);
  const map = maps?.light ?? null;
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [dark, setDark] = useState(false);
  const [year, setYear] = useState(YEAR_MAX);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setYear((y) => {
        if (y >= YEAR_MAX) { setPlaying(false); return YEAR_MAX; }
        return y + 1;
      });
    }, 250);
    return () => clearInterval(id);
  }, [playing]);

  const togglePlay = () => {
    if (!playing && year >= YEAR_MAX) setYear(YEAR_MIN);
    setPlaying((p) => !p);
  };
  const palette = usePalette();
  const palettes = usePalettes();
  const narrow = useNarrow();
  const [legendOpen, setLegendOpen] = useState(false);
  // Read during render only for the initial zoom.
  const initialZoom = useMemo(() => (isNarrowNow() ? ZOOM_NARROW : ZOOM_WIDE), []);

  const handleReady = useCallback((m: MapPair) => {
    setMaps(m);
    if (new URLSearchParams(location.search).has('e2e')) (window as unknown as { __map?: unknown }).__map = m.light;
    setDark(getMode() === 'dark');
  }, []);
  // Pad both cameras so the pins sit clear above the dock on a phone.
  useEffect(() => {
    if (!maps) return;
    const apply = () => {
      const dock = parseFloat(document.documentElement.style.getPropertyValue('--dock-height')) || 0;
      const padding = narrow ? { top: 190, bottom: dock + 24, left: 0, right: 0 } : { top: 0, bottom: 0, left: 0, right: 0 };
      for (const m of [maps.light, maps.dark]) if (m.getStyle()) m.setPadding(padding);
    };
    apply();
    const t = setTimeout(apply, 300);
    return () => clearTimeout(t);
  }, [maps, narrow]);

  const handleTeardown = useCallback(() => setMaps(null), []);

  const toggleMode = useCallback(() => {
    const next = getMode() === 'dark' ? 'light' : 'dark';
    setMode(next);
    setDark(next === 'dark');
  }, []);

  const marketBlocks: MarketBlock[] = useMemo(
    () =>
      Object.entries(markets).map(([slug, published]) => {
        const all = facilities.filter((f) => f.market_slug === slug);
        const check = checkAgainstRollups(all, published.live_mw, published.pipeline_mw);
        const visible = all.filter((f) => visibleInYear(f, year));
        const name = all[0]?.market_name ?? slug;
        // A derived number that failed the roll-up check is never shown.
        return check.ok
          ? { slug, name, live: liveMw(visible), pipeline: pipelineMw(visible), fellBack: false }
          : { slug, name, live: published.live_mw, pipeline: published.pipeline_mw, fellBack: true };
      }),
    [markets, facilities, year],
  );

  const selected = isStack(selectedSlug) ? null : pinned.find((f) => f.slug === selectedSlug) ?? null;
  const openStack = isStack(selectedSlug) ? markers.find((m) => m.id === selectedSlug) ?? null : null;
  const operational = pinned.filter((f) => f.status === 'operational').length;
  const dim = 'var(--ink-dim)';

  return (
    <MapRoot
      center={CENTRE}
      zoom={initialZoom}
      onReady={handleReady}
      onTeardown={handleTeardown}
    >
      <FacilitiesLayer
        map={maps?.light ?? null}
        markers={markers}
        palette={palettes?.light ?? null}
        year={year}
        hoveredId={hoveredSlug}
        selectedId={selectedSlug}
        interactive
        markerScale={narrow ? 0.8 : 1}
        onSelect={setSelectedSlug}
        onHover={setHoveredSlug}
      />
      <FacilitiesLayer
        map={maps?.dark ?? null}
        markers={markers}
        palette={palettes?.dark ?? null}
        year={year}
        hoveredId={hoveredSlug}
        selectedId={selectedSlug}
        markerScale={narrow ? 0.8 : 1}
      />

      <TimeDock
        markets={marketBlocks}
        year={year}
        onYear={(y) => { setPlaying(false); setYear(y); }}
        shown={pinned.filter((f) => visibleInYear(f, year)).length}
        total={pinned.length}
        playing={playing}
        onPlayToggle={togglePlay}
      />

      <HeadlineBlock title="Data centres" subline="Singapore and Johor" live>
        <CounterStrip
          primary={{ label: 'facilities', value: pinned.length }}
          secondary={[{ label: 'operational', value: operational }]}
        />
      </HeadlineBlock>

      <ControlStack>
        <ControlButton label="Zoom in" onClick={() => map?.zoomIn()}>+</ControlButton>
        <ControlButton label="Zoom out" onClick={() => map?.zoomOut()}>−</ControlButton>
        <ControlButton label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleMode}>
          {dark ? '☀' : '☾'}
        </ControlButton>
        {narrow && (
          <ControlButton label={legendOpen ? 'Hide legend' : 'Show legend'} onClick={() => setLegendOpen((o) => !o)}>
            i
          </ControlButton>
        )}
      </ControlStack>

      {palette && (!narrow || legendOpen) && (
        <LegendCanvas
          mode="swatches"
          title="Status and type"
          items={[
            { label: 'Operational', colour: palette.status.operational },
            { label: 'Under construction', colour: palette.status.under_construction },
            { label: 'Planning', colour: palette.status.planning },
            { label: 'Announced', colour: palette.status.announced },
            { label: 'Decommissioned', colour: palette.status.decommissioned },
            { label: 'Campus stack (count, best status)', colour: `${glyphDataUri('server')} center / 70% no-repeat ${dim}` },
            { label: 'Hyperscale', colour: `${glyphDataUri('campus')} center / 80% no-repeat ${dim}` },
            { label: 'Colocation', colour: `${glyphDataUri('server')} center / 80% no-repeat ${dim}` },
            { label: 'Wholesale', colour: `${glyphDataUri('building')} center / 80% no-repeat ${dim}` },
            { label: 'Enterprise', colour: `${glyphDataUri('company')} center / 80% no-repeat ${dim}` },
          ]}
        />
      )}

      <StackFanout
        map={map}
        marker={openStack}
        year={year}
        onPick={setSelectedSlug}
        onClose={() => setSelectedSlug(null)}
      />

      <DetailSidebar
        open={selected !== null}
        eyebrow={selected?.operator ?? undefined}
        title={selected?.name ?? ''}
        onClose={() => setSelectedSlug(null)}
      >
        {selected && <FacilityDetail facility={selected} all={facilities} />}
      </DetailSidebar>

    </MapRoot>
  );
}
