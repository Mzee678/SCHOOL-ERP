import { useAsync } from '../../hooks/useAsync';
import { loadClassReports } from '../../lib/reportData';
import ReportsTable from './ReportsTable';

export default function Reports() {
  const { data, error } = useAsync(() => loadClassReports(), []);
  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Reports</h1>
      <p className="mb-4 mt-1 text-xs text-mute">How each class is doing: grades, attendance and quizzes.</p>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data && <ReportsTable data={data} />}
    </div>
  );
}
