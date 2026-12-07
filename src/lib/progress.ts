export interface CourseWithLessons { id: string; title: string; lessons: { id: string }[] }
export interface AssignmentLite { id: string; title: string; due_at: string | null }

/** Several classes can give the same course; show it once. */
export function uniqueCourses(courses: (CourseWithLessons | null | undefined)[]): CourseWithLessons[] {
  return [...new Map(courses.filter((c): c is CourseWithLessons => !!c).map((c) => [c.id, c])).values()];
}

export function courseProgress(course: CourseWithLessons, done: Set<string>): { done: number; total: number; percent: number } {
  const total = course.lessons.length;
  const finished = course.lessons.filter((l) => done.has(l.id)).length;
  return { done: finished, total, percent: total === 0 ? 0 : Math.round((100 * finished) / total) };
}

export function pendingAssignments<T extends AssignmentLite>(all: T[], submittedIds: Set<string>): T[] {
  return all.filter((a) => !submittedIds.has(a.id));
}
