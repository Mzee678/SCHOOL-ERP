import { useEffect, useRef, useState } from 'react';

/** Milliseconds left until `deadline` (a local timestamp), or null when there is no deadline. Calls onExpire once at zero. */
export function useCountdown(deadline: number | null, onExpire?: () => void, tickMs = 250): number | null {
  const [left, setLeft] = useState<number | null>(deadline === null ? null : Math.max(0, deadline - Date.now()));
  const fired = useRef(false);
  const callback = useRef(onExpire);
  callback.current = onExpire;

  useEffect(() => {
    fired.current = false;
    if (deadline === null) { setLeft(null); return; }
    const tick = () => {
      const remaining = Math.max(0, deadline - Date.now());
      setLeft(remaining);
      if (remaining === 0 && !fired.current) { fired.current = true; callback.current?.(); }
    };
    tick();
    const t = setInterval(tick, tickMs);
    return () => clearInterval(t);
  }, [deadline, tickMs]);

  return left;
}
