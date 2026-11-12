import { useEffect, useState } from 'react';
import { statusColours, halo, markerAccent, getMode, type Mode } from '../theme/map-style.js';
import type { Status } from '../data/schema.js';

export type Palette = {
  status: Record<Status, string>;
  halo: { width: number; colour: string };
  /** Neutral colour for hover disc and selection ring. */
  accent: string;
};

function paletteFor(mode?: Mode): Palette {
  return { status: statusColours(mode), halo: halo(mode), accent: markerAccent(mode) };
}

/** Both modes' palettes, for the two stacked maps. Null until mounted. */
export function usePalettes(): Record<Mode, Palette> | null {
  const [palettes, setPalettes] = useState<Record<Mode, Palette> | null>(null);
  useEffect(() => {
    setPalettes({ light: paletteFor('light'), dark: paletteFor('dark') });
  }, []);
  return palettes;
}

/**
 * Theme colours live in CSS custom properties, which resolve only once the
 * stylesheet is applied. Reading them in a render body returns `transparent`
 * on the hydration pass — which silently produced an empty legend while the
 * map layer (read inside an effect) looked correct.
 *
 * Resolves after mount, and again whenever [data-mode] flips, so a light/dark
 * switch re-tunes the data colours instead of stranding the previous mode's.
 * Returns null until the first resolve so callers can hold off rendering.
 */
export function usePalette(): Palette | null {
  const [palette, setPalette] = useState<Palette | null>(null);

  useEffect(() => {
    const resolve = () => setPalette(paletteFor(getMode()));
    resolve();

    const observer = new MutationObserver(resolve);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-mode'],
    });
    return () => observer.disconnect();
  }, []);

  return palette;
}
