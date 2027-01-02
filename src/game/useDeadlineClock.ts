import { useEffect, useState } from 'react';

/** Refresh a visible countdown only while its deadline is in the future. */
export function useDeadlineClock(deadline: number | undefined): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (deadline === undefined || !Number.isFinite(deadline)) return;
    let timer: number | undefined;
    const refresh = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      timer = current < deadline ? window.setTimeout(refresh, Math.min(1000, deadline - current)) : undefined;
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [deadline]);
  return now;
}
