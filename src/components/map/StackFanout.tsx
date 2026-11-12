import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { Marker } from '../../lib/campus.js';
import type { Facility } from '../../data/schema.js';
import { Icon } from '../kit/Icon.js';
import { FACILITY_TYPE_ICON, normaliseType } from '../kit/iconPaths.js';
import { visibleInYear } from '../../lib/timeline.js';
import './StackFanout.css';

export type StackFanoutProps = {
  map: mapboxgl.Map | null;
  /** The open stack, or null when closed. */
  stack: Marker | null;
  year: number;
  onPick: (slug: string) => void;
  onClose: () => void;
};

const ITEM_W = 92;
const ITEM_H = 68;
const HEADER_H = 40;
const MARGIN = 12;
const MIN_RADIUS = 76;
const EXIT_MS = 260;

type Pos = { x: number; y: number };

function useViewport() {
  const [vp, setVp] = useState({ w: 1024, h: 768 });
  useEffect(() => {
    const read = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  return vp;
}

export function StackFanout({ map, stack, year, onPick, onClose }: StackFanoutProps) {
  // Keep the last stack mounted while the exit ease plays.
  const [current, setCurrent] = useState<Marker | null>(stack);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Pos | null>(null);
  const vp = useViewport();
  const firstItem = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (stack) {
      setCurrent(stack);
      return;
    }
    setOpen(false);
    const t = window.setTimeout(() => setCurrent(null), EXIT_MS);
    return () => window.clearTimeout(t);
  }, [stack]);

  // Anchor on the stack's screen position and follow the map.
  useLayoutEffect(() => {
    if (!map || !stack) return;
    const update = () => {
      try {
        const p = map.project([stack.lng, stack.lat]);
        setPos({ x: p.x, y: p.y });
      } catch {
        /* map removed */
      }
    };
    update();
    map.on('move', update);
    map.on('resize', update);
    return () => {
      map.off('move', update);
      map.off('resize', update);
    };
  }, [map, stack]);

  // Open on the frame after mount so the transition has a start state.
  useEffect(() => {
    if (!stack || !pos) return;
    const id = requestAnimationFrame(() => {
      setOpen(true);
      firstItem.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [stack, pos === null]);

  useEffect(() => {
    if (!stack) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [stack, onClose]);

  if (!current || !pos) return null;

  const members: Facility[] = current.members.filter((m) => visibleInYear(m, year));
  const n = Math.max(members.length, 1);
  const radius = Math.max(MIN_RADIUS, Math.ceil((n * (ITEM_W + 8)) / (2 * Math.PI)));
  const bodyW = 2 * radius + ITEM_W;
  const bodyH = 2 * radius + ITEM_H;
  const width = Math.min(bodyW, vp.w - 2 * MARGIN);
  const maxHeight = Math.min(HEADER_H + bodyH, vp.h - 2 * MARGIN);
  const height = Math.min(HEADER_H + bodyH, maxHeight);

  // Clock centre on the anchor, then clamped so the whole card stays on screen.
  const wantLeft = pos.x - width / 2;
  const wantTop = pos.y - HEADER_H - bodyH / 2;
  const left = Math.min(Math.max(wantLeft, MARGIN), Math.max(MARGIN, vp.w - width - MARGIN));
  const top = Math.min(Math.max(wantTop, MARGIN), Math.max(MARGIN, vp.h - height - MARGIN));
  const originX = Math.min(Math.max(pos.x - left, 0), width);
  const originY = Math.min(Math.max(pos.y - top, 0), height);

  return (
    <>
      <div
        className="stack-fanout__scrim"
        data-open={open}
        data-testid="stack-scrim"
        onClick={onClose}
      />
      <div
        className="glass stack-fanout"
        data-open={open}
        data-testid="stack-fanout"
        role="dialog"
        aria-label={current.label ?? 'Campus'}
        style={{
          left,
          top,
          width,
          maxHeight,
          transformOrigin: `${originX}px ${originY}px`,
        }}
      >
        <header className="stack-fanout__header">
          <span className="stack-fanout__title">{current.label ?? 'Campus'}</span>
          <span className="stack-fanout__count mono">{members.length}</span>
        </header>
        <div className="stack-fanout__body">
          <div className="stack-fanout__clock" style={{ width: bodyW, height: bodyH }}>
            {members.map((m, i) => {
              const angle = (i / n) * Math.PI * 2 - Math.PI / 2; // 12 o'clock first
              const cx = bodyW / 2 + Math.cos(angle) * radius;
              const cy = bodyH / 2 + Math.sin(angle) * radius;
              return (
                <button
                  key={m.slug}
                  ref={i === 0 ? firstItem : undefined}
                  type="button"
                  className="stack-fanout__item"
                  data-status={m.status}
                  data-testid="stack-member"
                  style={{ left: cx - ITEM_W / 2, top: cy - ITEM_H / 2, width: ITEM_W, minHeight: ITEM_H }}
                  onClick={() => onPick(m.slug)}
                >
                  <span className="stack-fanout__box">
                    <Icon name={FACILITY_TYPE_ICON[normaliseType(m.facility_type)]} size={18} />
                  </span>
                  <span className="stack-fanout__name">{m.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
