import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import Linkified from '../../components/Linkified';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { useUnlockedCourses } from '../../hooks/useUnlockedCourses';
import { visibleCourses } from '../../lib/lessonCode';
import { courseProgress } from '../../lib/progress';
import { supabase } from '../../lib/supabase';
import UnlockLesson from './UnlockLesson';

interface Lesson { id: string; position: number; title: string; body: string | null }
interface Course { id: string; title: string; language: string; lessons: Lesson[] }

interface Loaded { rows: { class_id: string | null; course: Course }[]; managed: { class_id: string; course_id: string | null }[]; done: string[] }

async function load(uid: string): Promise<Loaded> {
  const [cc, pr, ts] = await Promise.all([
    supabase.from('class_courses').select('class_id,courses(id,title,language,lessons(id,position,title,body))'),
    supabase.from('progress_records').select('lesson_id').eq('student_id', uid),
    supabase.from('timetable_slots').select('class_id,course_id'),
  ]);
  const failed = [cc, pr].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  // The timetable only exists once 010 and 011 have been run. Until then every course shows, exactly as before.
  const managed = ts.error ? [] : ((ts.data ?? []) as { class_id: string; course_id: string | null }[]);
  const rows = ((cc.data ?? []) as unknown as { class_id?: string | null; courses: Course | null }[])
    .filter((r): r is { class_id?: string | null; courses: Course } => !!r.courses)
    .map((r) => ({ class_id: r.class_id ?? null, course: r.courses }));
  return { rows, managed, done: ((pr.data ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id) };
}

export default function CoursesPage() {
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [v, reload] = useReload();
  const { ids, refresh } = useUnlockedCourses();
  const { data, error } = useAsync(() => load(uid), [uid, v]);
  // The ticks start from what was loaded, and the learner's own changes sit on top of that until the page loads again.
  const [edit, setEdit] = useState<{ from: Loaded; set: Set<string> } | null>(null);
  const done = useMemo(() => (edit && edit.from === data ? edit.set : new Set(data?.done ?? [])), [edit, data]);
  const setDone: Dispatch<SetStateAction<Set<string>>> = useCallback((update) => {
    if (!data) return;
    setEdit((prev) => {
      const base = prev && prev.from === data ? prev.set : new Set(data.done);
      return { from: data, set: typeof update === 'function' ? update(base) : update };
    });
  }, [data]);
  const courses = useMemo(
    () => (data ? visibleCourses(data.rows, data.managed, ids).map((c) => ({ ...c, lessons: [...c.lessons].sort((a, b) => a.position - b.position) })) : null),
    [data, ids],
  );
  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">My courses</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Tick a lesson when you finish it. Your progress is saved.</p>
      <UnlockLesson onUnlocked={() => { reload(); void refresh(); }} />
      {!courses ? (error ? <div role="alert" className="text-[13px] text-err">{error}</div> : <div className="text-mute">Loading...</div>)
        : courses.length === 0 ? <div className="card text-mute">No courses yet. Join a class and your tutor will add courses.</div>
        : <CourseList uid={uid} courses={courses} done={done} setDone={setDone} />}
    </div>
  );
}

function CourseList({ uid, courses, done, setDone }: { uid: string; courses: Course[]; done: Set<string>; setDone: Dispatch<SetStateAction<Set<string>>> }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [reading, setReading] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState('');
  const flip = (set: Set<string>, id: string) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); return n; };

  const toggle = async (lessonId: string, finished: boolean) => {
    setProblem('');
    setDone((d) => { const n = new Set(d); if (finished) n.add(lessonId); else n.delete(lessonId); return n; }); // show the change at once
    const { error } = finished
      ? await supabase.from('progress_records').insert({ student_id: uid, lesson_id: lessonId })
      : await supabase.from('progress_records').delete().eq('student_id', uid).eq('lesson_id', lessonId);
    if (error) {
      setDone((d) => { const n = new Set(d); if (finished) n.delete(lessonId); else n.add(lessonId); return n; }); // undo
      setProblem(error.message);
    }
  };

  return (
    <>
      {problem && <div role="alert" className="mb-3 text-[13px] text-err">{problem}</div>}
      {courses.map((c) => {
        const p = courseProgress(c, done);
        return (
          <section key={c.id} className="card">
            <div className="flex items-center gap-3">
              <span className="chip">{c.title.slice(0, 2)}</span>
              <div className="min-w-0 flex-1"><b>{c.title}</b><small className="block text-xs text-mute">{c.language} · {p.percent}% complete</small>
                <div className="bar"><i style={{ width: `${p.percent}%` }} /></div></div>
              <button type="button" className="btn" aria-expanded={open.has(c.id)} onClick={() => setOpen((o) => flip(o, c.id))}>Lessons</button>
            </div>
            {open.has(c.id) && (
              <div className="mt-2">
                {c.lessons.map((l) => (
                  <div key={l.id} className="py-1.5">
                    <div className="flex items-center gap-2">
                      <label className="flex flex-1 cursor-pointer items-center gap-2">
                        <input type="checkbox" checked={done.has(l.id)} onChange={(e) => void toggle(l.id, e.target.checked)} />{l.title}
                      </label>
                      {l.body && <button type="button" className="btn !px-2.5 !py-1" onClick={() => setReading((r) => flip(r, l.id))}>{reading.has(l.id) ? 'Hide' : 'Read'}</button>}
                    </div>
                    {l.body && reading.has(l.id) && <div className="ml-6 mt-1.5 whitespace-pre-wrap rounded-xl px-3 py-2.5 shadow-inset"><Linkified text={l.body} /></div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
