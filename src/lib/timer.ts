export type Urgency = 'calm' | 'warning' | 'urgent';

/** "5:07" under an hour, "1:05:07" from an hour up. Never negative. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}

export function urgency(ms: number): Urgency {
  if (ms <= 60_000) return 'urgent';
  if (ms <= 5 * 60_000) return 'warning';
  return 'calm';
}

/**
 * The server tells us when time ends and what its own clock says right now.
 * The gap between the two is what counts, so a phone with the wrong date or time cannot add or remove minutes.
 */
export function localDeadline(endsAt: string, serverNow: string, localNow: number = Date.now()): number {
  return localNow + (Date.parse(endsAt) - Date.parse(serverNow));
}

export function describeLimit(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (h === 0) return part(m, 'minute');
  return m === 0 ? part(h, 'hour') : `${part(h, 'hour')} ${part(m, 'minute')}`;
}

/** "Due in 2 days 3 hours", "Due in 45 minutes", "Overdue by 1 hour". */
export function formatDueIn(ms: number): string {
  const late = ms < 0;
  const mins = Math.floor(Math.abs(ms) / 60_000);
  const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const text = d > 0 ? (h > 0 ? `${part(d, 'day')} ${part(h, 'hour')}` : part(d, 'day'))
    : h > 0 ? (m > 0 ? `${part(h, 'hour')} ${part(m, 'minute')}` : part(h, 'hour'))
    : part(m, 'minute');
  return late ? `Overdue by ${text}` : `Due in ${text}`;
}
