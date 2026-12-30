import { useEffect, useState } from 'react';

/** Refresh a visible countdown only while its deadline is in the future. */
export function useDeadlineClock(deadline: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === undefined || !Number.isFinite(deadline)) return;
    let timer: number | undefined;
    const refresh = () => {
      const current = Date.now();
      setNow(current);
      if (timer !== undefined) window.clearTimeout(timer);
      timer = current < deadline ? window.setTimeout(refresh, Math.min(1000, deadline - current)) : undefined;
    };
    refresh();
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [deadline]);
  return now;
}
