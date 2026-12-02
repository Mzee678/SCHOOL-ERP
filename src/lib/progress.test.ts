import { courseProgress, pendingAssignments, uniqueCourses } from './progress';

const course = { id: 'c1', title: 'Python', lessons: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }] };

describe('courseProgress', () => {
  it('counts finished lessons and rounds the percent', () => {
    expect(courseProgress(course, new Set(['a']))).toEqual({ done: 1, total: 4, percent: 25 });
    expect(courseProgress({ ...course, lessons: course.lessons.slice(0, 3) }, new Set(['a']))).toMatchObject({ percent: 33 });
  });
  it('ignores lessons from other courses', () => expect(courseProgress(course, new Set(['zzz'])).done).toBe(0));
  it('handles a course with no lessons', () => expect(courseProgress({ ...course, lessons: [] }, new Set())).toEqual({ done: 0, total: 0, percent: 0 }));
});

describe('uniqueCourses', () => {
  it('shows a course once even if two classes give it, and drops nulls', () => {
    expect(uniqueCourses([course, null, { ...course }, undefined])).toHaveLength(1);
  });
});

describe('pendingAssignments', () => {
  it('removes handed-in work', () => {
    const all = [{ id: '1', title: 'A', due_at: null }, { id: '2', title: 'B', due_at: null }];
    expect(pendingAssignments(all, new Set(['1'])).map((a) => a.id)).toEqual(['2']);
  });
});
