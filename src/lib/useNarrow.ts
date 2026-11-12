import { useSyncExternalStore } from 'react';

/** Phone layout breakpoint: 700 px wide or less. */
export const NARROW_MAX = 700;
const QUERY = `(max-width: ${NARROW_MAX}px)`;

/** One-off read. Safe on the server (false). Use during render only for initial values. */
export function isNarrowNow(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches;
}

function subscribe(onChange: () => void): () => void {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

/** Live: re-renders when the viewport crosses the breakpoint. */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribe, isNarrowNow, () => false);
}
