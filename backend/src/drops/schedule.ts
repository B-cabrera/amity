/**
 * When drops happen. Cadence is config, not cron: the job runner runs whatever drop row is due, and
 * each drop schedules the next with nextDropAt. Times are wall-clock in the drop's time zone, so
 * daylight saving moves the UTC time, not the local one.
 */
export const DROP_SCHEDULE = {
  timeZone: 'America/Los_Angeles',
  /** 0 = Sunday … 6 = Saturday. */
  weekday: 4,
  hour: 19,
  /** Pods close this long before the next drop, so nobody is in two pods at once. */
  podsCloseBeforeNextDropMs: 60 * 60 * 1000,
} as const;

type Schedule = typeof DROP_SCHEDULE;

/** The first drop time strictly after `after`. */
export function nextDropAt(after: Date, schedule: Schedule = DROP_SCHEDULE): Date {
  const local = wallClock(after, schedule.timeZone);
  const daysAhead = (schedule.weekday - local.weekday + 7) % 7;

  for (const extraWeeks of [0, 1]) {
    const day = new Date(
      Date.UTC(local.year, local.month - 1, local.day + daysAhead + extraWeeks * 7),
    );
    const candidate = fromWallClock(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
      schedule.hour,
      schedule.timeZone,
    );
    if (candidate > after) return candidate;
  }

  throw new Error('unreachable: a weekly drop is always within 8 days');
}

/**
 * When the pods formed at `dropAt` close: shortly before the following drop. A drop off the schedule
 * (`pnpm drop --now`) inside that window would close before it formed, so it closes a week later.
 */
export function podsCloseAt(dropAt: Date, schedule: Schedule = DROP_SCHEDULE): Date {
  const next = nextDropAt(dropAt, schedule);
  const close = new Date(next.getTime() - schedule.podsCloseBeforeNextDropMs);
  if (close > dropAt) return close;
  return new Date(nextDropAt(next, schedule).getTime() - schedule.podsCloseBeforeNextDropMs);
}

type WallClock = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function wallClock(instant: Date, timeZone: string): WallClock {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      weekday: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    })
      .formatToParts(instant)
      .map((part) => [part.type, part.value]),
  );

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: WEEKDAYS.indexOf(parts.weekday!),
  };
}

/** The instant when the clock in `timeZone` reads the given date at `hour`:00. */
function fromWallClock(year: number, month: number, day: number, hour: number, timeZone: string) {
  const asUtc = Date.UTC(year, month - 1, day, hour);
  // the zone's offset can differ on either side of a DST change, so correct twice
  let instant = asUtc - offsetMs(new Date(asUtc), timeZone);
  instant = asUtc - offsetMs(new Date(instant), timeZone);
  return new Date(instant);
}

function offsetMs(instant: Date, timeZone: string): number {
  const local = wallClock(instant, timeZone);
  const localAsUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  return localAsUtc - Math.floor(instant.getTime() / 60_000) * 60_000;
}

/** The calendar day of `instant` in `timeZone`, as "YYYY-MM-DD" (sorts as dates do). */
export function localDay(instant: Date, timeZone: string = DROP_SCHEDULE.timeZone): string {
  const { year, month, day } = wallClock(instant, timeZone);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** `hour`:00 on the calendar day of `instant` in `timeZone`. */
export function atLocalHour(
  instant: Date,
  hour: number,
  timeZone: string = DROP_SCHEDULE.timeZone,
): Date {
  const { year, month, day } = wallClock(instant, timeZone);
  return fromWallClock(year, month, day, hour, timeZone);
}
