import { describeDbError, findConflict, formatRange, fromMinutes, groupByWeekday, overlaps, toMinutes, validateTimes } from './timetable';

const slot = (id: string, tutor: string, cls: string, weekday: number, start: string, end: string) => ({ id, tutor_id: tutor, class_id: cls, weekday, start_min: toMinutes(start)!, end_min: toMinutes(end)! });

describe('times', () => {
  it('turns a time into minutes and back', () => {
    expect(toMinutes('08:30')).toBe(510);
    expect(toMinutes('0:00')).toBe(0);
    expect(toMinutes('23:59')).toBe(1439);
    expect(fromMinutes(510)).toBe('08:30');
    expect(fromMinutes(1440)).toBe('24:00');
    expect(formatRange(480, 570)).toBe('08:00 to 09:30');
  });
  it('rejects things that are not a time of day', () => {
    for (const bad of ['', 'abc', '24:00', '12:60', '8', '8:5', '12:30pm']) expect(toMinutes(bad)).toBeNull();
  });
  it('explains unusable start and end times', () => {
    expect(validateTimes('', '09:00')).toMatch(/Choose a start time/);
    expect(validateTimes('09:00', '09:00')).toMatch(/end after it starts/);
    expect(validateTimes('10:00', '09:00')).toMatch(/end after it starts/);
    expect(validateTimes('09:00', '10:00')).toBeNull();
  });
});

describe('clashes', () => {
  it('treats back to back courses as fine and real overlaps as clashes', () => {
    const a = { weekday: 1, start_min: 540, end_min: 600 };
    expect(overlaps(a, { weekday: 1, start_min: 600, end_min: 660 })).toBe(false);
    expect(overlaps(a, { weekday: 1, start_min: 480, end_min: 540 })).toBe(false);
    expect(overlaps(a, { weekday: 1, start_min: 570, end_min: 630 })).toBe(true);
    expect(overlaps(a, { weekday: 1, start_min: 500, end_min: 700 })).toBe(true);
    expect(overlaps(a, { weekday: 2, start_min: 540, end_min: 600 })).toBe(false);
  });
  const existing = [slot('s1', 't1', 'c1', 1, '09:00', '10:00')];
  it('finds a tutor who is already teaching then', () => {
    const c = findConflict(existing, { tutor_id: 't1', class_id: 'c2', weekday: 1, start_min: toMinutes('09:30')!, end_min: toMinutes('10:30')! });
    expect(c?.kind).toBe('tutor');
    expect(c?.with.id).toBe('s1');
  });
  it('finds a class that already has a course then', () => {
    const c = findConflict(existing, { tutor_id: 't2', class_id: 'c1', weekday: 1, start_min: toMinutes('09:30')!, end_min: toMinutes('10:30')! });
    expect(c?.kind).toBe('class');
  });
  it('finds nothing for a free time or another day', () => {
    expect(findConflict(existing, { tutor_id: 't1', class_id: 'c1', weekday: 1, start_min: toMinutes('10:00')!, end_min: toMinutes('11:00')! })).toBeNull();
    expect(findConflict(existing, { tutor_id: 't1', class_id: 'c1', weekday: 2, start_min: toMinutes('09:00')!, end_min: toMinutes('10:00')! })).toBeNull();
  });
  it('does not clash a course with itself when it is being edited', () => {
    expect(findConflict(existing, { tutor_id: 't1', class_id: 'c1', weekday: 1, start_min: toMinutes('09:15')!, end_min: toMinutes('10:15')! }, 's1')).toBeNull();
  });
});

describe('groupByWeekday', () => {
  it('lists only days with courses, Monday first, in time order', () => {
    const g = groupByWeekday([slot('a', 't', 'c', 3, '14:00', '15:00'), slot('b', 't', 'c', 1, '10:00', '11:00'), slot('c', 't', 'c', 1, '08:00', '09:00')]);
    expect(g.map((d) => d.label)).toEqual(['Monday', 'Wednesday']);
    expect(g[0].slots.map((s) => s.id)).toEqual(['c', 'b']);
  });
  it('is empty with no courses', () => expect(groupByWeekday([])).toEqual([]));
});

describe('describeDbError', () => {
  it('explains a clash for the tutor and for the class', () => {
    expect(describeDbError('conflicting key value violates exclusion constraint "timetable_tutor_no_overlap"')).toBe('That tutor already has a course at that time.');
    expect(describeDbError('violates exclusion constraint "timetable_class_no_overlap"')).toBe('That class already has a course at that time.');
  });
  it('says when the timetable has not been set up yet', () => {
    expect(describeDbError('relation "public.timetable_slots" does not exist')).toMatch(/010_timetable\.sql/);
    expect(describeDbError("Could not find the table 'public.timetable_slots' in the schema cache")).toMatch(/010_timetable\.sql/);
  });
  it('leaves other messages alone', () => expect(describeDbError('permission denied')).toBe('permission denied'));
});
