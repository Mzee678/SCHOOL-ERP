import { attendanceSummary, buildClassReports, reportsToCsv, summarizeAssignments } from './reports';

describe('summarizeAssignments', () => {
  const as = [{ id: 'a1' }, { id: 'a2' }, { id: 'a3' }];
  it('counts handed in, graded, pending and the average of graded work', () => {
    expect(summarizeAssignments(as, [{ assignment_id: 'a1', grade: 80 }, { assignment_id: 'a2', grade: null }])).toEqual({ total: 3, handedIn: 2, graded: 1, pending: 1, average: 80 });
  });
  it('ignores submissions for other assignments', () => expect(summarizeAssignments(as, [{ assignment_id: 'zzz', grade: 100 }]).handedIn).toBe(0));
  it('has no average until something is graded', () => expect(summarizeAssignments(as, []).average).toBeNull());
  it('rounds the average', () => expect(summarizeAssignments(as, [{ assignment_id: 'a1', grade: 85 }, { assignment_id: 'a2', grade: 86 }]).average).toBe(86));
});

describe('attendanceSummary', () => {
  it('counts late as attending', () => {
    expect(attendanceSummary([{ status: 'present' }, { status: 'late' }, { status: 'absent' }, { status: 'present' }])).toEqual({ present: 2, late: 1, absent: 1, total: 4, rate: 75 });
  });
  it('has no rate before any attendance is taken', () => expect(attendanceSummary([]).rate).toBeNull());
});

describe('buildClassReports', () => {
  const input = {
    classes: [{ id: 'c1', name: 'Python', tutor: 'Karla', learners: 3 }, { id: 'c2', name: 'Web', tutor: 'Peter', learners: 0 }],
    assignments: [{ id: 'a1', class_id: 'c1' }, { id: 'a2', class_id: 'c2' }],
    submissions: [{ assignment_id: 'a1', grade: 70 }, { assignment_id: 'a1', grade: 90 }, { assignment_id: 'a2', grade: 10 }],
    attendance: [{ class_id: 'c1', status: 'present' as const }, { class_id: 'c1', status: 'absent' as const }],
    quizzes: [{ id: 'q1', class_id: 'c1' }],
    attempts: [{ quiz_id: 'q1', score: 60 }, { quiz_id: 'q1', score: 100 }, { quiz_id: 'other', score: 0 }],
  };
  it('keeps each class numbers separate', () => {
    const [py, web] = buildClassReports(input);
    expect(py).toMatchObject({ name: 'Python', tutor: 'Karla', learners: 3, assignments: 1, averageGrade: 80, attendanceRate: 50, quizAverage: 80 });
    expect(web).toMatchObject({ assignments: 1, averageGrade: 10, attendanceRate: null, quizAverage: null });
  });
  it('writes a CSV with a header and quoted cells', () => {
    const csv = reportsToCsv(buildClassReports({ ...input, classes: [{ id: 'c1', name: 'Python, "advanced"', tutor: 'Karla', learners: 3 }] }));
    const [head, row] = csv.split('\n');
    expect(head).toBe('"Class","Tutor","Learners","Assignments","Average grade","Attendance %","Quiz average"');
    expect(row).toBe('"Python, ""advanced""","Karla","3","1","80","50","80"');
  });
});
