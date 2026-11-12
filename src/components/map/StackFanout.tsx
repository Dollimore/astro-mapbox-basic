import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { Marker } from '../../lib/campus.js';
import { visibleInYear } from '../../lib/timeline.js';
import { iconForType } from '../kit/iconPaths.js';
import { Icon } from '../kit/Icon.js';
import './StackFanout.css';

const CARD_W = 320;
const MARGIN = 12;

export type StackFanoutProps = {
  map: mapboxgl.Map | null;
  marker: Marker | null;
  year: number;
  onPick: (slug: string) => void;
  onClose: () => void;
};

export function StackFanout({ map, marker, year, onPick, onClose }: StackFanoutProps) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Marker | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [cardH, setCardH] = useState(280);
  const card = useRef<HTMLDivElement>(null);

  // Keep the last marker mounted while the closing ease plays.
  useEffect(() => {
    if (marker) {
      setShown(marker);
      const id = requestAnimationFrame(() => setOpen(true));
      return () => cancelAnimationFrame(id);
    }
    setOpen(false);
    const t = setTimeout(() => setShown(null), 260);
    return () => clearTimeout(t);
  }, [marker]);

  useEffect(() => {
    if (!map || !shown || map.getStyle() == null) return;
    const update = () => {
      const p = map.project([shown.lng, shown.lat]);
      setAnchor({ x: p.x, y: p.y });
    };
    update();
    map.on('move', update);
    map.on('resize', update);
    return () => {
      try { map.off('move', update); map.off('resize', update); } catch { /* removed */ }
    };
  }, [map, shown]);

  useEffect(() => {
    if (!marker) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [marker, onClose]);

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight);
  });

  if (!shown || !anchor) return null;
  const members = shown.members.filter((m) => visibleInYear(m, year));
  const n = members.length;
  const radius = n <= 1 ? 0 : Math.max(70, n * 22);
  const faceSize = radius * 2 + 120;

  // Keep the card on screen at any anchor position.
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxH = Math.min(vh - MARGIN * 2, 460);
  const h = Math.min(cardH, maxH);
  const cardW = Math.min(CARD_W, vw - MARGIN * 2);
  const left = Math.min(Math.max(anchor.x - cardW / 2, MARGIN), vw - cardW - MARGIN);
  const top = Math.min(Math.max(anchor.y - h / 2, MARGIN), vh - h - MARGIN);

  return (
    <div className="fanout" data-open={open} data-testid="stack-fanout">
      <div className="fanout__scrim" data-testid="fanout-scrim" onClick={onClose} />
      <div
        ref={card}
        className="glass fanout__card"
        style={{ left, top, width: cardW, maxHeight: maxH, transformOrigin: `${anchor.x - left}px ${anchor.y - top}px` }}
      >
        <header className="fanout__head">
          <span>Campus</span>
          <span className="mono">{shown.members.length}</span>
        </header>
        <div className="fanout__body">
          <div className="fanout__face" style={{ width: faceSize, height: faceSize }}>
            {members.map((m, i) => {
              const a = (i / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
              const x = faceSize / 2 + Math.cos(a) * radius;
              const y = faceSize / 2 + Math.sin(a) * radius;
              return (
                <button
                  key={m.slug}
                  type="button"
                  className="fanout__member"
                  style={{ left: x, top: y, ['--chip' as string]: `var(--status-${m.status.replace(/_/g, '-')})` }}
                  onClick={() => onPick(m.slug)}
                  data-testid="fanout-member"
                >
                  <span className="fanout__box"><Icon name={iconForType(m.facility_type)} size={18} /></span>
                  <span className="fanout__name">{m.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
