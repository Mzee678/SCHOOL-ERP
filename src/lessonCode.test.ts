import { codeWindow, describeCodeError, describeRedeem, formatCode, normalizeCode, visibleCourses } from './lessonCode';

describe('code text', () => {
  it('tidies what a learner typed', () => {
    expect(normalizeCode(' k7q - m3x ')).toBe('K7QM3X');
    expect(normalizeCode('k7q_m3x!')).toBe('K7QM3X');
    expect(normalizeCode('')).toBe('');
  });
  it('shows a code in two halves', () => {
    expect(formatCode('K7QM3X')).toBe('K7Q-M3X');
    expect(formatCode('ABC')).toBe('ABC');
  });
});

describe('codeWindow', () => {
  const lesson = { weekday: 3, start_min: 540, end_min: 600 }; // Wednesday 09:00 to 10:00
  const at = (iso: string) => new Date(iso);                    // 2026-12-16 is a Wednesday; Nairobi is UTC+3
  it('is not today on another day', () => expect(codeWindow(lesson, at('2026-12-15T07:00:00Z'))).toEqual({ state: 'not-today' }));
  it('is early before ten minutes ahead, and says when it opens', () => expect(codeWindow(lesson, at('2026-12-16T05:49:00Z'))).toEqual({ state: 'early', opensAtMin: 530 }));
  it('opens ten minutes ahead', () => expect(codeWindow(lesson, at('2026-12-16T05:50:00Z')).state).toBe('open'));
  it('stays open during the lesson and the hour after', () => {
    expect(codeWindow(lesson, at('2026-12-16T06:30:00Z')).state).toBe('open');
    expect(codeWindow(lesson, at('2026-12-16T07:59:00Z')).state).toBe('open'); // 10:59
  });
  it('is over from an hour after the lesson ends', () => expect(codeWindow(lesson, at('2026-12-16T08:00:00Z')).state).toBe('over')); // 11:00
  it('follows Nairobi time, not the device clock', () => expect(codeWindow(lesson, at('2026-12-16T23:30:00Z')).state).toBe('not-today')); // already Thursday there
});

describe('describeRedeem', () => {
  it('says what was unlocked', () => {
    expect(describeRedeem({ ok: true, course_title: 'HTML 1 lessons' })).toBe('Unlocked: HTML 1 lessons. You can find it below.');
    expect(describeRedeem({ ok: true, course_title: null })).toBe('Lesson unlocked.');
  });
  it('explains each way it can fail', () => {
    expect(describeRedeem({ ok: false, reason: 'invalid' })).toMatch(/not right/);
    expect(describeRedeem({ ok: false, reason: 'expired' })).toMatch(/expired/);
    expect(describeRedeem({ ok: false, reason: 'locked' })).toMatch(/Too many wrong tries/);
    expect(describeRedeem({ ok: false, reason: 'signin' })).toMatch(/sign in/);
  });
});

describe('describeCodeError', () => {
  it('says when the codes have not been set up', () => {
    expect(describeCodeError('Could not find the function public.redeem_session_code(p_code) in the schema cache')).toMatch(/011_lesson_codes\.sql/);
    expect(describeCodeError('function issue_session_code(uuid) does not exist')).toMatch(/011_lesson_codes\.sql/);
  });
  it('leaves other messages alone', () => expect(describeCodeError('This lesson is over, so its code has expired.')).toBe('This lesson is over, so its code has expired.'));
});

describe('visibleCourses', () => {
  const a = { id: 'a', title: 'A' };
  const b = { id: 'b', title: 'B' };
  it('shows courses that the timetable is not involved in', () => {
    expect(visibleCourses([{ class_id: 'c1', course: a }], [], [])).toEqual([a]);
  });
  it('holds back a timetabled course until it is unlocked', () => {
    const rows = [{ class_id: 'c1', course: a }, { class_id: 'c1', course: b }];
    const managed = [{ class_id: 'c1', course_id: 'a' }];
    expect(visibleCourses(rows, managed, [])).toEqual([b]);
    expect(visibleCourses(rows, managed, ['a'])).toEqual([a, b]);
  });
  it('only holds a course back in the class where the timetable gave it', () => {
    const rows = [{ class_id: 'c1', course: a }, { class_id: 'c2', course: a }];
    expect(visibleCourses(rows, [{ class_id: 'c1', course_id: 'a' }], [])).toEqual([a]);
  });
  it('shows each course once', () => {
    expect(visibleCourses([{ class_id: 'c1', course: a }, { class_id: 'c2', course: a }], [], [])).toEqual([a]);
  });
  it('ignores timetable lessons that have no course', () => {
    expect(visibleCourses([{ class_id: 'c1', course: a }], [{ class_id: 'c1', course_id: null }], [])).toEqual([a]);
  });
  it('copes with rows that do not say which class they came from', () => {
    expect(visibleCourses([{ class_id: null, course: a }], [{ class_id: 'c1', course_id: 'a' }], [])).toEqual([a]);
  });
});
