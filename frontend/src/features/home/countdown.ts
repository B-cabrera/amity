const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** How often a countdown redraws, and how often it asks for fresh data once it has run out. */
export const TICK_MS = MINUTE_MS;
export const ELAPSED_RETRY_MS = 30_000;

export const msUntil = (deadline: string, now: number) => new Date(deadline).getTime() - now;

/** "3d 4h", "4h 12m", "12m" or "less than a minute"; rounds down, since a countdown shouldn't promise time it lacks. */
export function formatDuration(ms: number) {
  if (ms < MINUTE_MS) return 'less than a minute';

  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/** The pod card's "Closes in 3d 4h". */
export function formatClosesIn(ms: number) {
  if (ms <= 0) return 'Closing now';
  return ms < MINUTE_MS ? 'Closes in less than a minute' : `Closes in ${formatDuration(ms)}`;
}

/** The pod card's "Intro due in 1d 20h". */
export function formatIntroDue(ms: number) {
  if (ms <= 0) return 'Intro due now';
  return ms < MINUTE_MS ? 'Intro due in less than a minute' : `Intro due in ${formatDuration(ms)}`;
}

/** The "in 2d 5h" beside a drop time. */
export function formatDropsIn(ms: number) {
  if (ms <= 0) return 'Dropping now';
  return ms < MINUTE_MS ? 'Drops in less than a minute' : `Drops in ${formatDuration(ms)}`;
}

/** "Thursday", in the device's time zone. */
export const formatDropWeekday = (dropAt: string) =>
  new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(new Date(dropAt));

/** "Thursday at 7 PM", in the device's time zone (the drop is 7 PM Pacific, where Amity runs). */
export function formatDropTime(dropAt: string) {
  const date = new Date(dropAt);
  const weekday = formatDropWeekday(dropAt);
  const parts = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: 'numeric',
    hour12: true,
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const minutes = part('minute');
  const time = `${part('hour')}${minutes === '00' ? '' : `:${minutes}`} ${part('dayPeriod')}`;
  return `${weekday} at ${time}`;
}

/** When to redraw next: at the next tick, or sooner if the deadline lands first. */
export const nextTickDelay = (remainingMs: number) =>
  remainingMs <= 0 ? ELAPSED_RETRY_MS : Math.min(remainingMs, TICK_MS);
