/** Helpers for the weekly timetable of courses. Times are stored as minutes after midnight, in Nairobi time. */

export const WEEKDAYS: { n: number; label: string }[] = [
  { n: 1, label: 'Monday' }, { n: 2, label: 'Tuesday' }, { n: 3, label: 'Wednesday' }, { n: 4, label: 'Thursday' },
  { n: 5, label: 'Friday' }, { n: 6, label: 'Saturday' }, { n: 7, label: 'Sunday' },
];

/** "08:30" to 510. Anything that is not a real time of day gives null. */
export function toMinutes(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h <= 23 && min <= 59 ? h * 60 + min : null;
}

/** 510 to "08:30". */
export const fromMinutes = (total: number): string => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;

export const formatRange = (start: number, end: number): string => `${fromMinutes(start)} to ${fromMinutes(end)}`;

/** The message to show when the start and end typed in are not usable, or null when they are fine. */
export function validateTimes(start: string, end: string): string | null {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null) return 'Choose a start time and an end time.';
  if (e <= s) return 'The course must end after it starts.';
  return null;
}

export interface SlotLike { id: string; class_id: string; tutor_id: string; weekday: number; start_min: number; end_min: number }

/** Two courses clash when they share a day and overlap. Back to back (one ends as the next starts) is fine. */
export const overlaps = (a: Pick<SlotLike, 'weekday' | 'start_min' | 'end_min'>, b: Pick<SlotLike, 'weekday' | 'start_min' | 'end_min'>): boolean =>
  a.weekday === b.weekday && a.start_min < b.end_min && b.start_min < a.end_min;

/** Finds a course that the new one would clash with, for the same tutor or for the same class. */
export function findConflict<T extends SlotLike>(slots: T[], c: Omit<SlotLike, 'id'>, ignoreId?: string): { kind: 'tutor' | 'class'; with: T } | null {
  for (const s of slots) {
    if (s.id === ignoreId || !overlaps(s, c)) continue;
    if (s.tutor_id === c.tutor_id) return { kind: 'tutor', with: s };
    if (s.class_id === c.class_id) return { kind: 'class', with: s };
  }
  return null;
}

/** Days that have courses, Monday first, each day's courses in time order. */
export function groupByWeekday<T extends { weekday: number; start_min: number }>(slots: T[]): { weekday: number; label: string; slots: T[] }[] {
  return WEEKDAYS
    .map((d) => ({ weekday: d.n, label: d.label, slots: slots.filter((s) => s.weekday === d.n).sort((a, b) => a.start_min - b.start_min) }))
    .filter((d) => d.slots.length > 0);
}

/** Turns a database message into something a person can act on. */
export function describeDbError(message: string): string {
  if (message.includes('timetable_tutor_no_overlap')) return 'That tutor already has a course at that time.';
  if (message.includes('timetable_class_no_overlap')) return 'That class already has a course at that time.';
  if (/timetable_slots/.test(message) && /(does not exist|schema cache|Could not find)/i.test(message)) return 'The timetable is not set up in Supabase yet. Run 010_timetable.sql in the SQL editor first.';
  return message;
}
