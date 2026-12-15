import { useEffect, useState } from 'react';

import { secondsUntil } from './cooldown';

/** Counts down to `deadline`, and to a new one after each `restart(deadline)`. */
export function useCooldown(initialDeadline: number) {
  const [{ deadline, now }, setClock] = useState(() => ({
    deadline: initialDeadline,
    now: Date.now(),
  }));
  const secondsLeft = secondsUntil(deadline, now);
  const running = secondsLeft > 0;

  // measured against a deadline because timers stop while the app is in the background reading the SMS
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setClock((clock) => ({ ...clock, now: Date.now() })), 500);
    return () => clearInterval(timer);
  }, [running]);

  return {
    secondsLeft,
    restart: (nextDeadline: number) => setClock({ deadline: nextDeadline, now: Date.now() }),
  };
}
