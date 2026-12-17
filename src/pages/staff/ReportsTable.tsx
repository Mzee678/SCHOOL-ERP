import { downloadText } from '../../lib/download';
import { reportsToCsv, type ClassReport } from '../../lib/reports';

const pct = (n: number | null, suffix = '') => (n === null ? '-' : `${n}${suffix}`);

/** The class report table with its CSV button. Shared by the Reports page and each school's page. */
export default function ReportsTable({ data, filename = 'class-report.csv' }: { data: ClassReport[]; filename?: string }) {
  return (
    <section className="card overflow-x-auto">
      <div className="mb-2 flex items-center justify-between"><h2 className="m-0 text-sm font-semibold">Classes</h2>
        <button type="button" className="btn" disabled={data.length === 0} onClick={() => downloadText(filename, reportsToCsv(data))}>Download as CSV</button></div>
      {data.length === 0 ? <div className="text-mute">No classes yet.</div> : (
        <table className="w-full border-collapse text-[13px]">
          <thead><tr className="text-left text-xs text-mute"><th className="py-1.5">Class</th><th>Tutor</th><th>Learners</th><th>Assignments</th><th>Average grade</th><th>Attendance</th><th>Quiz average</th></tr></thead>
          <tbody>{data.map((r) => <tr key={r.classId} className="border-t border-line"><td className="py-2 font-semibold">{r.name}</td><td>{r.tutor}</td><td>{r.learners}</td><td>{r.assignments}</td><td>{pct(r.averageGrade, '/100')}</td><td>{pct(r.attendanceRate, '%')}</td><td>{pct(r.quizAverage, '%')}</td></tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
