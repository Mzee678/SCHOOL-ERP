import { useAsync } from '../../hooks/useAsync';
import { downloadText } from '../../lib/download';
import { buildClassReports, reportsToCsv, type AttendanceStatus } from '../../lib/reports';
import { supabase } from '../../lib/supabase';

async function load() {
  const [cl, as, su, at, qz, qa] = await Promise.all([
    supabase.from('classes').select('id,name,profiles!classes_tutor_id_fkey(display_name),class_memberships(student_id)'),
    supabase.from('assignments').select('id,class_id'),
    supabase.from('submissions').select('assignment_id,grade'),
    supabase.from('attendance').select('class_id,status'),
    supabase.from('quizzes').select('id,class_id'),
    supabase.from('quiz_attempts').select('quiz_id,score'),
  ]);
  const failed = [cl, as, su, at, qz, qa].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return buildClassReports({
    classes: ((cl.data ?? []) as unknown as { id: string; name: string; profiles: { display_name: string } | null; class_memberships: unknown[] }[])
      .map((c) => ({ id: c.id, name: c.name, tutor: c.profiles?.display_name ?? '', learners: c.class_memberships.length })),
    assignments: (as.data ?? []) as { id: string; class_id: string }[],
    submissions: (su.data ?? []) as { assignment_id: string; grade: number | null }[],
    attendance: (at.data ?? []) as { class_id: string; status: AttendanceStatus }[],
    quizzes: (qz.data ?? []) as { id: string; class_id: string }[],
    attempts: (qa.data ?? []) as { quiz_id: string; score: number }[],
  });
}

const pct = (n: number | null, suffix = '') => (n === null ? '-' : `${n}${suffix}`);

export default function Reports() {
  const { data, error } = useAsync(load, []);
  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Reports</h1>
      <p className="mb-4 mt-1 text-xs text-mute">How each class is doing: grades, attendance and quizzes.</p>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data && (
        <section className="card overflow-x-auto">
          <div className="mb-2 flex items-center justify-between"><h2 className="m-0 text-sm font-semibold">Classes</h2>
            <button type="button" className="btn" disabled={data.length === 0} onClick={() => downloadText('class-report.csv', reportsToCsv(data))}>Download as CSV</button></div>
          {data.length === 0 ? <div className="text-mute">No classes yet.</div> : (
            <table className="w-full border-collapse text-[13px]">
              <thead><tr className="text-left text-xs text-mute"><th className="py-1.5">Class</th><th>Tutor</th><th>Learners</th><th>Assignments</th><th>Average grade</th><th>Attendance</th><th>Quiz average</th></tr></thead>
              <tbody>{data.map((r) => <tr key={r.classId} className="border-t border-line"><td className="py-2 font-semibold">{r.name}</td><td>{r.tutor}</td><td>{r.learners}</td><td>{r.assignments}</td><td>{pct(r.averageGrade, '/100')}</td><td>{pct(r.attendanceRate, '%')}</td><td>{pct(r.quizAverage, '%')}</td></tr>)}</tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
