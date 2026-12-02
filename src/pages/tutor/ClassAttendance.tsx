import { useState } from 'react';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { supabase } from '../../lib/supabase';
import type { AttendanceStatus } from '../../lib/reports';
import type { ManagedClass, Msg } from './types';

const OPTIONS: [AttendanceStatus, string][] = [['present', 'Present'], ['late', 'Late'], ['absent', 'Absent']];
const localDate = (): string => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in the tutor's own time zone

export default function ClassAttendance({ cls }: { cls: ManagedClass }) {
  const today = localDate();
  const [date, setDate] = useState(today);
  const [marks, setMarks] = useState<Record<string, AttendanceStatus>>({});
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data: saved } = useAsync(async () => {
    const { data, error } = await supabase.from('attendance').select('student_id,status').eq('class_id', cls.id).eq('on_date', date);
    if (error) throw new Error(error.message);
    return new Map(((data ?? []) as { student_id: string; status: AttendanceStatus }[]).map((r) => [r.student_id, r.status]));
  }, [cls.id, date]);

  const members = cls.class_memberships;
  const statusOf = (id: string): AttendanceStatus => marks[id] ?? saved?.get(id) ?? 'present';

  const save = async () => {
    setMsg(null);
    const rows = members.map((m) => ({ student_id: m.student_id, status: statusOf(m.student_id) }));
    const { data, error } = await supabase.rpc('save_attendance', { p_class: cls.id, p_date: date, p_rows: rows });
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: `Saved attendance for ${data ?? rows.length} learner(s).` });
  };

  return (
    <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Attendance</h2>
      <div className="mb-2 flex flex-wrap gap-2">
        <input type="date" aria-label="Attendance date" className="field !w-auto !py-2" max={today} value={date} onChange={(e) => { setDate(e.target.value); setMarks({}); }} />
        <button type="button" className="btn" onClick={() => setMarks(Object.fromEntries(members.map((m) => [m.student_id, 'present'])))}>Mark all present</button>
      </div>
      {members.length === 0 && <div className="text-mute">No learners yet.</div>}
      {members.map((m) => {
        const name = m.profiles?.display_name ?? 'Learner';
        return (
          <div key={m.student_id} className="row-item"><div className="min-w-0 flex-1"><b>{name}</b></div>
            <select aria-label={`Status for ${name}`} className="field !w-auto !py-2" value={statusOf(m.student_id)} onChange={(e) => setMarks((x) => ({ ...x, [m.student_id]: e.target.value as AttendanceStatus }))}>
              {OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></div>
        );
      })}
      {members.length > 0 && <button type="button" className="btn btn-primary mt-2" onClick={() => void save()}>Save attendance</button>}
      <Status msg={msg} />
    </section>
  );
}
