import { useEffect, useRef, useState } from 'react';

interface UseSyncedTimerOptions {
  endsAt: number | null;
  paused: boolean;
  remainingMs: number;
  serverTime: number;
  active: boolean;
  onTickSecond?: (secondsLeft: number) => void;
}

export function useSyncedTimer({
  endsAt,
  paused,
  remainingMs,
  serverTime,
  active,
  onTickSecond,
}: UseSyncedTimerOptions) {
  const offsetRef = useRef(0);
  const lastSecRef = useRef<number | null>(null);
  const onTickRef = useRef(onTickSecond);

  useEffect(() => {
    onTickRef.current = onTickSecond;
  }, [onTickSecond]);

  // Keep clock offset synchronized with authoritative server timestamps
  useEffect(() => {
    if (serverTime) {
      offsetRef.current = serverTime - Date.now();
    }
  }, [serverTime]);

  const computeMs = () => {
    if (!active) return remainingMs;
    if (paused || !endsAt) return Math.max(0, remainingMs);
    const syncedNow = Date.now() + offsetRef.current;
    return Math.max(0, endsAt - syncedNow);
  };

  const [msLeft, setMsLeft] = useState<number>(computeMs);

  useEffect(() => {
    setMsLeft(computeMs());
    if (!active || paused || !endsAt) {
      lastSecRef.current = null;
      return;
    }

    const interval = setInterval(() => {
      const ms = computeMs();
      setMsLeft(ms);
      const sec = Math.ceil(ms / 1000);
      if (sec !== lastSecRef.current) {
        lastSecRef.current = sec;
        onTickRef.current?.(sec);
      }
    }, 100);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, paused, remainingMs, active]);

  return {
    msLeft,
    secondsLeft: Math.ceil(msLeft / 1000),
  };
}
