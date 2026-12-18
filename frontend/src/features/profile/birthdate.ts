const DIGITS_MAX = 8;

/** Keeps the digits typed so far and lays them out as MM/DD/YYYY, adding slashes as needed. */
export function formatBirthdateInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, DIGITS_MAX);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  return parts.filter(Boolean).join('/');
}

/** An ISO date (YYYY-MM-DD) from a complete, real MM/DD/YYYY date; null for anything else. */
export function birthdateToIso(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!match) return null;

  const [month, day, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Date rolls 02/30 over to March, so a date that doesn't survive the trip isn't real
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCFullYear(year);
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? `${match[3]}-${match[1]}-${match[2]}` : null;
}

/** MM/DD/YYYY from an ISO date (YYYY-MM-DD). */
export function birthdateFromIso(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${month}/${day}/${year}`;
}
