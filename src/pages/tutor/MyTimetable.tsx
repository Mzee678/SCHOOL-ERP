import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAsync } from '../../hooks/useAsync';
import { supabase } from '../../lib/supabase';
import LessonCode from './LessonCode';
import { describeDbError, formatRange, groupByWeekday, nairobiNow, nextSlot, weekdayName } from '../../lib/timetable';

type One<T> = T | T[] | null;
const first = <T,>(v: One<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v);
interface Slot {
  id: string; class_id: string; weekday: number; start_min: number; end_min: number; room: string | null; note: string | null;
  classes: One<{ name: string; grade_level: number | null; schools: One<{ name: string }> }>;
  courses: One<{ title: string }>;
}

/** A tutor's own weekly lessons, as set by the administrator. */
export default function MyTimetable() {
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const { data, error } = useAsync(async () => {
    const { data: rows, error: e } = await supabase.from('timetable_slots').select('id,class_id,weekday,start_min,end_min,room,note,classes(name,grade_level,schools(name)),courses(title)').eq('tutor_id', uid).order('weekday').order('start_min');
    if (e) throw new Error(describeDbError(e.message));
    return (rows ?? []) as unknown as Slot[];
  }, [uid]);

  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (!data) return <div className="text-mute">Loading...</div>;

  const today = nairobiNow().weekday;
  const next = nextSlot(data);
  const nextClass = next ? first(next.slot.classes)?.name ?? 'your class' : '';
  const days = groupByWeekday(data);

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">My timetable</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Your weekly lessons, set by the administrator. Times are Nairobi time.</p>
      {data.length === 0 && <div className="card text-mute">Nothing on your timetable yet. The administrator will add your lessons here.</div>}
      {next && (
        <section className="card" aria-label="Next lesson"><h2 className="mb-1 mt-0 text-sm font-semibold">{next.current ? 'On now' : 'Next lesson'}</h2>
          <b>{nextClass}</b>
          <div className="text-xs text-mute">{next.today ? 'Today' : weekdayName(next.slot.weekday)} · {formatRange(next.slot.start_min, next.slot.end_min)}</div>
        </section>
      )}
      {days.map((d) => (
        <section key={d.weekday} className="card" aria-label={d.label}><h2 className="mb-1 mt-0 text-sm font-semibold">{d.label}{d.weekday === today && <span className="ml-2 rounded-xl px-2 py-0.5 text-[11px] text-brand-ink shadow-soft">Today</span>}</h2>
          {d.slots.map((s) => {
            const cls = first(s.classes);
            const where = [first(s.courses)?.title, s.room].filter(Boolean).join(' · ');
            return (
              <div key={s.id} className="row-item flex-wrap">
                <span className="rounded-xl px-3 py-1.5 text-xs font-semibold shadow-soft">{formatRange(s.start_min, s.end_min)}</span>
                <div className="min-w-[11rem] flex-1"><b>{cls?.name ?? 'Class'}</b>{first(cls?.schools ?? null) ? <span className="ml-2 text-xs text-mute">{first(cls?.schools ?? null)?.name}</span> : null}
                  {(where || s.note) && <small className="block text-xs text-mute">{[where, s.note].filter(Boolean).join(' · ')}</small>}</div>
                <Link to={`/class/${s.class_id}`} className="btn" aria-label={`Open ${cls?.name ?? 'class'}`}>Open class</Link>
                {d.weekday === today && <LessonCode slot={s} />}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
