import { useEffect, useState } from 'react';

const QUERY = '(max-width: 700px)';

/** True at 700 px wide or less. Safe to call during render on the client only. */
export function isNarrowNow(): boolean {
  return typeof window !== 'undefined' && window.matchMedia(QUERY).matches;
}

export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(QUERY);
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return narrow;
}
