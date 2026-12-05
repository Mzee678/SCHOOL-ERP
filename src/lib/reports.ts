export type AttendanceStatus = 'present' | 'late' | 'absent';

const avg = (nums: number[]): number | null => (nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : null);

export function summarizeAssignments(assignments: { id: string }[], subs: { assignment_id: string; grade: number | null }[]) {
  const ids = new Set(assignments.map((a) => a.id));
  const mine = subs.filter((s) => ids.has(s.assignment_id));
  const grades = mine.map((s) => s.grade).filter((g): g is number => g != null);
  return { total: assignments.length, handedIn: mine.length, graded: grades.length, pending: assignments.length - mine.length, average: avg(grades) };
}

/** Late counts as attending. The rate is the share of days the learner was there. */
export function attendanceSummary(rows: { status: AttendanceStatus }[]) {
  const count = (s: AttendanceStatus) => rows.filter((r) => r.status === s).length;
  const present = count('present'), late = count('late'), absent = count('absent'), total = rows.length;
  return { present, late, absent, total, rate: total === 0 ? null : Math.round((100 * (present + late)) / total) };
}

export interface ClassReport { classId: string; name: string; tutor: string; learners: number; assignments: number; averageGrade: number | null; attendanceRate: number | null; quizAverage: number | null }

export function buildClassReports(input: {
  classes: { id: string; name: string; tutor: string; learners: number }[];
  assignments: { id: string; class_id: string }[];
  submissions: { assignment_id: string; grade: number | null }[];
  attendance: { class_id: string; status: AttendanceStatus }[];
  quizzes: { id: string; class_id: string }[];
  attempts: { quiz_id: string; score: number }[];
}): ClassReport[] {
  return input.classes.map((c) => {
    const as = input.assignments.filter((a) => a.class_id === c.id);
    const quizIds = new Set(input.quizzes.filter((q) => q.class_id === c.id).map((q) => q.id));
    return {
      classId: c.id, name: c.name, tutor: c.tutor, learners: c.learners, assignments: as.length,
      averageGrade: summarizeAssignments(as, input.submissions).average,
      attendanceRate: attendanceSummary(input.attendance.filter((r) => r.class_id === c.id)).rate,
      quizAverage: avg(input.attempts.filter((a) => quizIds.has(a.quiz_id)).map((a) => a.score)),
    };
  });
}

const cell = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
export function reportsToCsv(rows: ClassReport[]): string {
  const head = ['Class', 'Tutor', 'Learners', 'Assignments', 'Average grade', 'Attendance %', 'Quiz average'];
  return [head.map(cell).join(','), ...rows.map((r) => [r.name, r.tutor, r.learners, r.assignments, r.averageGrade, r.attendanceRate, r.quizAverage].map(cell).join(','))].join('\n');
}
