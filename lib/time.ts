/**
 * Diary times. The database stores UTC; people type and read UK time (Europe/London), including
 * across the clock changes. Pure functions, unit-tested.
 */
export const TIME_ZONE = 'Europe/London';

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

/** Minutes that London is ahead of UTC at a given instant (0 in winter, 60 in summer). */
function londonOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/**
 * "2026-12-10T14:30" or "2026-12-10" typed in London time, as a UTC ISO string. Null if the text
 * isn't a real date and time. In the autumn's repeated hour the earlier (summer-time) instant is used.
 */
export function londonToUtc(value: string): string | null {
  const m = LOCAL.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h = '00', mi = '00'] = m.slice(1).map((v) => v ?? undefined) as string[];
  const naive = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi));
  const check = new Date(naive);
  if (
    check.getUTCFullYear() !== Number(y) ||
    check.getUTCMonth() !== Number(mo) - 1 ||
    check.getUTCDate() !== Number(d) ||
    Number(h) > 23 ||
    Number(mi) > 59
  )
    return null;
  // Try summer time first, then winter time, and keep the one that reads back as typed.
  for (const offset of [60, 0]) {
    const candidate = new Date(naive - offset * 60000);
    if (londonOffsetMinutes(candidate) === offset) return candidate.toISOString();
  }
  // The spring-forward gap (e.g. 01:30 on the last Sunday in March): move forward an hour.
  return new Date(naive).toISOString();
}

/** A UTC instant as the value for <input type="datetime-local"> in London time. */
export function utcToLondonInput(iso: string): string {
  const at = new Date(iso);
  const shifted = new Date(at.getTime() + londonOffsetMinutes(at) * 60000);
  return shifted.toISOString().slice(0, 16);
}

/** The London calendar date (YYYY-MM-DD) of a UTC instant. */
export function londonDate(iso: string): string {
  return utcToLondonInput(iso).slice(0, 10);
}

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));

/** A plain date (YYYY-MM-DD, no time) for display, e.g. "3 Nov 2026". */
export function formatPlainDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/** Monday (YYYY-MM-DD) of the London week containing the given London date. */
export function weekStart(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(Date.UTC(y!, m! - 1, d!));
  const dow = (at.getUTCDay() + 6) % 7; // Monday = 0
  at.setUTCDate(at.getUTCDate() - dow);
  return at.toISOString().slice(0, 10);
}

/** A plain date plus some days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(Date.UTC(y!, m! - 1, d! + days));
  return at.toISOString().slice(0, 10);
}
