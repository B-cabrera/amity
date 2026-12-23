import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { msUntil, nextTickDelay } from './countdown';

/**
 * Milliseconds left until `deadline`, redrawn about once a minute. Once the deadline passes it
 * calls `onElapsed` right away and then on a slower beat until the deadline moves (the new pod or
 * drop time arrives), since the server needs a moment to catch up.
 */
export function useCountdown(deadline: string, onElapsed: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = msUntil(deadline, now);

  const onElapsedRef = useRef(onElapsed);
  useEffect(() => {
    onElapsedRef.current = onElapsed;
  });

  useEffect(() => {
    if (remaining <= 0) onElapsedRef.current();
    const timer = setTimeout(() => setNow(Date.now()), nextTickDelay(remaining));
    return () => clearTimeout(timer);
  }, [remaining]);

  // timers pause while the app is in the background, so catch up when it comes back
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(Date.now());
    });
    return () => subscription.remove();
  }, []);

  return remaining;
}
