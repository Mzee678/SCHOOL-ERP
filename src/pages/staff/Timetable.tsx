import { useState } from 'react';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { supabase } from '../../lib/supabase';
import { WEEKDAYS, describeDbError, findConflict, formatRange, fromMinutes, groupByWeekday, toMinutes, validateTimes } from '../../lib/timetable';
import type { Msg } from '../tutor/types';

type One<T> = T | T[] | null;
const first = <T,>(v: One<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v);

interface Slot {
  id: string; class_id: string; tutor_id: string; course_id: string | null; weekday: number; start_min: number; end_min: number; room: string | null; note: string | null;
  classes: One<{ name: string; grade_level: number | null; schools: One<{ name: string }> }>;
  profiles: One<{ display_name: string }>;
  courses: One<{ title: string }>;
}
interface ClassOpt { id: string; name: string; grade_level: number | null; tutor_id: string | null; schools: One<{ name: string }> }
interface Person { id: string; display_name: string; username: string }
interface Form { classId: string; tutorId: string; courseId: string; weekday: string; start: string; end: string; room: string; note: string }
const EMPTY: Form = { classId: '', tutorId: '', courseId: '', weekday: '1', start: '', end: '', room: '', note: '' };

async function load() {
  const [sl, cl, tu, co] = await Promise.all([
    supabase.from('timetable_slots').select('id,class_id,tutor_id,course_id,weekday,start_min,end_min,room,note,classes(name,grade_level,schools(name)),profiles!timetable_slots_tutor_id_fkey(display_name),courses(title)').order('weekday').order('start_min'),
    supabase.from('classes').select('id,name,grade_level,tutor_id,schools(name)').order('name'),
    supabase.from('profiles').select('id,display_name,username').eq('role', 'tutor').order('display_name'),
    supabase.from('courses').select('id,title').order('title'),
  ]);
  const failed = [sl, cl, tu, co].find((r) => r.error);
  if (failed?.error) throw new Error(describeDbError(failed.error.message));
  return {
    slots: (sl.data ?? []) as unknown as Slot[],
    classes: (cl.data ?? []) as unknown as ClassOpt[],
    tutors: (tu.data ?? []) as Person[],
    courses: (co.data ?? []) as { id: string; title: string }[],
  };
}

const className = (c: ClassOpt) => `${c.name}${first(c.schools) ? ` (${first(c.schools)?.name})` : ''}`;

/** The platform administrator builds the weekly timetable here: which tutor teaches which class, on which day, at what time. */
export default function Timetable() {
  const [v, reload] = useReload();
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [tutorFilter, setTutorFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(load, [v]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));
  const pickClass = (id: string) => {
    const tutor = data?.classes.find((c) => c.id === id)?.tutor_id;
    set({ classId: id, ...(form.tutorId === '' && tutor ? { tutorId: tutor } : {}) });
  };
  const reset = () => { setForm((f) => ({ ...EMPTY, weekday: f.weekday })); setEditing(null); };

  const save = async () => {
    if (!data) return;
    setMsg(null);
    if (!form.classId) return setMsg({ ok: false, text: 'Choose a class.' });
    if (!form.tutorId) return setMsg({ ok: false, text: 'Choose the tutor who will teach it.' });
    const bad = validateTimes(form.start, form.end);
    if (bad) return setMsg({ ok: false, text: bad });
    const row = { class_id: form.classId, tutor_id: form.tutorId, course_id: form.courseId || null, weekday: Number(form.weekday), start_min: toMinutes(form.start) as number, end_min: toMinutes(form.end) as number, room: form.room.trim() || null, note: form.note.trim() || null };
    const clash = findConflict(data.slots, row, editing ?? undefined);
    if (clash) return setMsg({ ok: false, text: clash.kind === 'tutor' ? 'That tutor already has a lesson at that time.' : 'That class already has a lesson at that time.' });
    const { error: e } = editing ? await supabase.from('timetable_slots').update(row).eq('id', editing) : await supabase.from('timetable_slots').insert(row);
    if (e) return setMsg({ ok: false, text: describeDbError(e.message) });
    setMsg({ ok: true, text: editing ? 'Lesson updated.' : 'Lesson added to the timetable.' });
    reset(); reload();
  };

  const edit = (s: Slot) => {
    setEditing(s.id); setMsg(null);
    setForm({ classId: s.class_id, tutorId: s.tutor_id, courseId: s.course_id ?? '', weekday: String(s.weekday), start: fromMinutes(s.start_min), end: fromMinutes(s.end_min), room: s.room ?? '', note: s.note ?? '' });
    window.scrollTo?.({ top: 0, behavior: 'smooth' });
  };
  const remove = async (s: Slot) => {
    if (!window.confirm('Remove this lesson from the timetable?')) return;
    const { error: e } = await supabase.from('timetable_slots').delete().eq('id', s.id);
    if (e) return setMsg({ ok: false, text: describeDbError(e.message) });
    if (editing === s.id) reset();
    setMsg({ ok: true, text: 'Lesson removed.' }); reload();
  };

  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (!data) return <div className="text-mute">Loading...</div>;

  const shown = data.slots.filter((s) => (!tutorFilter || s.tutor_id === tutorFilter) && (!classFilter || s.class_id === classFilter));
  const days = groupByWeekday(shown);

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Timetable</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Set who teaches which class, and when. Tutors see their own lessons, and learners see their class's lessons. Times are Nairobi time, repeating every week.</p>

      <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">{editing ? 'Change this lesson' : 'Add a lesson'}</h2>
        <div className="mb-2 grid grid-cols-2 gap-3 max-md:grid-cols-1">
          <div><label htmlFor="tt-class" className="mb-1 block text-xs text-mute">Class</label>
            <select id="tt-class" className="field" value={form.classId} onChange={(e) => pickClass(e.target.value)}><option value="">Choose a class...</option>{data.classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}</select></div>
          <div><label htmlFor="tt-tutor" className="mb-1 block text-xs text-mute">Tutor</label>
            <select id="tt-tutor" className="field" value={form.tutorId} onChange={(e) => set({ tutorId: e.target.value })}><option value="">Choose a tutor...</option>{data.tutors.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select></div>
          <div><label htmlFor="tt-course" className="mb-1 block text-xs text-mute">Course (optional)</label>
            <select id="tt-course" className="field" value={form.courseId} onChange={(e) => set({ courseId: e.target.value })}><option value="">Make one for this class</option>{data.courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
            <div className="mt-1 text-xs text-mute">Left as it is, a course for this class is made for the tutor, who adds the lessons inside it.</div></div>
          <div><label htmlFor="tt-day" className="mb-1 block text-xs text-mute">Day</label>
            <select id="tt-day" className="field" value={form.weekday} onChange={(e) => set({ weekday: e.target.value })}>{WEEKDAYS.map((d) => <option key={d.n} value={d.n}>{d.label}</option>)}</select></div>
          <div><label htmlFor="tt-start" className="mb-1 block text-xs text-mute">Starts</label>
            <input id="tt-start" type="time" className="field" value={form.start} onChange={(e) => set({ start: e.target.value })} /></div>
          <div><label htmlFor="tt-end" className="mb-1 block text-xs text-mute">Ends</label>
            <input id="tt-end" type="time" className="field" value={form.end} onChange={(e) => set({ end: e.target.value })} /></div>
          <div><label htmlFor="tt-room" className="mb-1 block text-xs text-mute">Room or place (optional)</label>
            <input id="tt-room" className="field" maxLength={60} value={form.room} onChange={(e) => set({ room: e.target.value })} /></div>
          <div><label htmlFor="tt-note" className="mb-1 block text-xs text-mute">Note (optional)</label>
            <input id="tt-note" className="field" maxLength={200} value={form.note} onChange={(e) => set({ note: e.target.value })} /></div>
        </div>
        <div className="flex gap-2"><button type="button" className="btn btn-primary" onClick={() => void save()}>{editing ? 'Save changes' : 'Add lesson'}</button>{editing && <button type="button" className="btn" onClick={reset}>Cancel</button>}</div>
        <Status msg={msg} />
      </section>

      <div className="mb-3.5 flex flex-wrap gap-3">
        <div><label htmlFor="tt-ft" className="mb-1 block text-xs text-mute">Show one tutor</label>
          <select id="tt-ft" className="field !py-2.5" value={tutorFilter} onChange={(e) => setTutorFilter(e.target.value)}><option value="">All tutors</option>{data.tutors.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select></div>
        <div><label htmlFor="tt-fc" className="mb-1 block text-xs text-mute">Show one class</label>
          <select id="tt-fc" className="field !py-2.5" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}><option value="">All classes</option>{data.classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}</select></div>
      </div>

      {data.slots.length === 0 && <div className="card text-mute">No lessons on the timetable yet. Add the first one above.</div>}
      {data.slots.length > 0 && days.length === 0 && <div className="card text-mute">No lessons match that filter.</div>}
      {days.map((d) => (
        <section key={d.weekday} className="card" aria-label={d.label}><h2 className="mb-1 mt-0 text-sm font-semibold">{d.label}</h2>
          {d.slots.map((s) => {
            const cls = first(s.classes);
            const where = [first(s.courses)?.title, s.room].filter(Boolean).join(' · ');
            return (
              <div key={s.id} className="row-item flex-wrap">
                <span className="rounded-xl px-3 py-1.5 text-xs font-semibold shadow-soft">{formatRange(s.start_min, s.end_min)}</span>
                <div className="min-w-[11rem] flex-1"><b>{cls?.name ?? 'Class'}</b>{first(cls?.schools ?? null) ? <span className="ml-2 text-xs text-mute">{first(cls?.schools ?? null)?.name}</span> : null}
                  <small className="block text-xs text-mute">Tutor {first(s.profiles)?.display_name ?? 'unknown'}{where ? ` · ${where}` : ''}{s.note ? ` · ${s.note}` : ''}</small></div>
                <button type="button" className="btn" aria-label={`Edit ${cls?.name ?? 'lesson'} on ${d.label} at ${fromMinutes(s.start_min)}`} onClick={() => edit(s)}>Edit</button>
                <button type="button" className="btn" aria-label={`Remove ${cls?.name ?? 'lesson'} on ${d.label} at ${fromMinutes(s.start_min)}`} onClick={() => void remove(s)}>Remove</button>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
