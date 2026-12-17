import { nairobiNow } from './timetable';

/** Lesson codes: made 10 minutes before a lesson, working until 60 minutes after it ends (Nairobi time). Mirrors 011_lesson_codes.sql. */
export const CODE_OPENS_BEFORE_MIN = 10;
export const CODE_GRACE_AFTER_MIN = 60;

/** What a learner typed, tidied: capitals only, no spaces or dashes. */
export const normalizeCode = (input: string): string => input.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** K7QM3X to K7Q-M3X, which is easier to read out in a classroom. */
export const formatCode = (code: string): string => (code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code);

export type CodeWindow = { state: 'not-today' } | { state: 'early'; opensAtMin: number } | { state: 'open' } | { state: 'over' };

/** Whether the code of a lesson can be asked for right now. */
export function codeWindow(slot: { weekday: number; start_min: number; end_min: number }, now: Date = new Date()): CodeWindow {
  const at = nairobiNow(now);
  if (slot.weekday !== at.weekday) return { state: 'not-today' };
  const opens = slot.start_min - CODE_OPENS_BEFORE_MIN;
  if (at.minutes < opens) return { state: 'early', opensAtMin: opens };
  if (at.minutes >= slot.end_min + CODE_GRACE_AFTER_MIN) return { state: 'over' };
  return { state: 'open' };
}

export interface RedeemResult { ok: boolean; reason?: 'invalid' | 'expired' | 'locked' | 'signin'; course_id?: string | null; course_title?: string | null; class_id?: string; class_name?: string }

/** What to tell a learner after they try a code. */
export function describeRedeem(r: RedeemResult): string {
  if (r.ok) return r.course_title ? `Unlocked: ${r.course_title}. You can find it below.` : 'Lesson unlocked.';
  switch (r.reason) {
    case 'expired': return 'That code has expired. Ask your tutor for the code for today\'s lesson.';
    case 'locked': return 'Too many wrong tries. Wait a few minutes, then try again.';
    case 'signin': return 'Please sign in again.';
    default: return 'That code is not right. Check it with your tutor and try again.';
  }
}

/** Turns a database message from the code functions into something readable. */
export function describeCodeError(message: string): string {
  if (/(redeem_session_code|issue_session_code)/.test(message) && /(does not exist|schema cache|Could not find)/i.test(message)) return 'Lesson codes are not set up in Supabase yet. Run 011_lesson_codes.sql first.';
  return message;
}

/**
 * Which courses a learner sees. A course that the timetable gives to a class stays hidden until the learner has used a lesson code for it.
 * Courses a tutor gave to a class by hand are shown as before.
 */
export function visibleCourses<T extends { id: string }>(rows: { class_id: string | null; course: T }[], managed: { class_id: string; course_id: string | null }[], unlocked: string[]): T[] {
  const timetabled = new Set(managed.filter((m) => m.course_id).map((m) => `${m.class_id}:${m.course_id}`));
  const open = new Set(unlocked);
  const seen = new Map<string, T>();
  for (const r of rows) {
    const held = r.class_id !== null && timetabled.has(`${r.class_id}:${r.course.id}`) && !open.has(r.course.id);
    if (!held && !seen.has(r.course.id)) seen.set(r.course.id, r.course);
  }
  return [...seen.values()];
}
