import { useEffect, useState } from 'react';

import { secondsUntil } from './cooldown';

/** Counts down from the moment it mounts, and again after each `restart()`. */
export function useCooldown(durationMs: number) {
  const [{ deadline, now }, setClock] = useState(() => startClock(durationMs));
  const secondsLeft = secondsUntil(deadline, now);
  const running = secondsLeft > 0;

  // measured against a deadline because timers stop while the app is in the background reading the SMS
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setClock((clock) => ({ ...clock, now: Date.now() })), 500);
    return () => clearInterval(timer);
  }, [running]);

  return { secondsLeft, restart: () => setClock(startClock(durationMs)) };
}

function startClock(durationMs: number) {
  const now = Date.now();
  return { now, deadline: now + durationMs };
}
