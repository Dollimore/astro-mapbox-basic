import { useEffect, useState } from 'react';
import { statusColours, halo, ringColour } from '../theme/map-style.js';
import type { Status } from '../data/schema.js';

export type Palette = {
  status: Record<Status, string>;
  halo: { width: number; colour: string };
  ring: string;
};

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
    const resolve = () => setPalette({ status: statusColours(), halo: halo(), ring: ringColour() });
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


/** Both palettes at once: the light and dark maps are mounted together. */
export function usePalettes(): { light: Palette; dark: Palette } | null {
  const [p, setP] = useState<{ light: Palette; dark: Palette } | null>(null);
  useEffect(() => {
    const one = (m: 'light' | 'dark'): Palette => ({ status: statusColours(m), halo: halo(m), ring: ringColour(m) });
    setP({ light: one('light'), dark: one('dark') });
  }, []);
  return p;
}
