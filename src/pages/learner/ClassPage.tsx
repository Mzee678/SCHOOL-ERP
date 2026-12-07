import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAsync } from '../../hooks/useAsync';
import { courseProgress, uniqueCourses, type CourseWithLessons } from '../../lib/progress';
import { attendanceSummary, type AttendanceStatus } from '../../lib/reports';
import { supabase } from '../../lib/supabase';
import { toolsFor } from '../../lib/tools';
import { TAB_LABEL, type Tab } from '../../lib/workspace';

interface ClassInfo { id: string; name: string; announcement: string; workspace_tabs: Tab[]; tools?: string[]; schools: { name: string } | null; profiles: { display_name: string } | null }
interface Note { id: string; title: string; body: string; file_path: string | null; file_name: string | null; created_at: string }
interface AssignmentRow { id: string; title: string; due_at: string | null; kind?: string; time_limit_minutes?: number | null }
interface QuizRow { id: string; title: string; time_limit_minutes?: number | null; max_attempts?: number | null }
interface ClassData {
  info: ClassInfo; notes: Note[]; assignments: AssignmentRow[]; grades: Map<string, number | null>;
  courses: CourseWithLessons[]; done: Set<string>; quizzes: QuizRow[]; best: Map<string, number>; attendance: { status: AttendanceStatus }[];
}

async function loadClass(id: string, uid: string): Promise<ClassData> {
  const [c, n, a, s, cc, pr, qz, qa, at] = await Promise.all([
    supabase.from('classes').select('id,name,announcement,workspace_tabs,tools,schools(name),profiles!classes_tutor_id_fkey(display_name)').eq('id', id).single(),
    supabase.from('class_notes').select('id,title,body,file_path,file_name,created_at').eq('class_id', id).order('created_at', { ascending: false }),
    supabase.from('assignments').select('id,title,due_at,kind,time_limit_minutes').eq('class_id', id).order('due_at', { ascending: true, nullsFirst: false }),
    supabase.from('submissions').select('assignment_id,grade').eq('student_id', uid),
    supabase.from('class_courses').select('courses(id,title,lessons(id))').eq('class_id', id),
    supabase.from('progress_records').select('lesson_id').eq('student_id', uid),
    supabase.from('quizzes').select('id,title,time_limit_minutes,max_attempts').eq('class_id', id),
    supabase.from('quiz_attempts').select('quiz_id,score').eq('student_id', uid),
    supabase.from('attendance').select('status').eq('class_id', id).eq('student_id', uid),
  ]);
  const failed = [c, n, a, s, cc, pr, qz, qa, at].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const best = new Map<string, number>();
  for (const r of (qa.data ?? []) as { quiz_id: string; score: number }[]) best.set(r.quiz_id, Math.max(best.get(r.quiz_id) ?? -1, r.score));
  return {
    info: c.data as unknown as ClassInfo,
    notes: (n.data ?? []) as Note[],
    assignments: (a.data ?? []) as AssignmentRow[],
    grades: new Map(((s.data ?? []) as { assignment_id: string; grade: number | null }[]).map((r) => [r.assignment_id, r.grade])),
    courses: uniqueCourses(((cc.data ?? []) as unknown as { courses: CourseWithLessons | null }[]).map((r) => r.courses)),
    done: new Set(((pr.data ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id)),
    quizzes: (qz.data ?? []) as QuizRow[],
    best,
    attendance: (at.data ?? []) as { status: AttendanceStatus }[],
  };
}

async function openFile(path: string): Promise<void> {
  const { data, error } = await supabase.storage.from('class-notes').createSignedUrl(path, 3600);
  if (error || !data) return;
  window.open(data.signedUrl, '_blank', 'noopener');
}

const Title = ({ children }: { children: string }) => <h2 className="mb-3 mt-0 text-sm font-semibold">{children}</h2>;

export default function ClassPage() {
  const { id = '' } = useParams();
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const { data, error, loading } = useAsync(() => loadClass(id, uid), [id, uid]);

  if (loading) return <div className="text-mute">Loading...</div>;
  if (error || !data) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  const { info, notes, assignments, grades, courses, done, quizzes, best, attendance } = data;
  const att = attendanceSummary(attendance);

  return (
    <div>
      <div className="mb-2"><Link className="btn" to="/">&larr; Home</Link></div>
      <h1 className="m-0 text-xl font-semibold">{info.name}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Tutor {info.profiles?.display_name}{info.schools ? ` · ${info.schools.name}` : ''}</p>
      {info.announcement && <section className="card"><Title>From your tutor</Title><div className="whitespace-pre-wrap">{info.announcement}</div></section>}
      <div className="grid grid-cols-[1fr_320px] gap-4 max-lg:grid-cols-1">
        <div>
          <section className="card"><Title>Coding spaces</Title>
            {toolsFor(info.tools).map((t) => (
              <div key={t.key} className="row-item"><div className="min-w-0 flex-1"><b>{t.name}</b>
                <small className="block text-xs text-mute">{t.key === 'builtin' ? <>You write: {info.workspace_tabs.map((x) => <span key={x} className="mr-1.5 inline-block rounded-xl bg-panel px-2 py-0.5 text-[11px] shadow-soft">{TAB_LABEL[x]}</span>)}</> : t.blurb}</small></div>
                <Link className="btn btn-primary" aria-label={`Open ${t.name}`} to={t.key === 'builtin' ? `/class/${info.id}/work` : `/class/${info.id}/tool/${t.key}`}>Open</Link></div>
            ))}
          </section>
          <section className="card"><Title>Assignments</Title>
            {assignments.length === 0 && <div className="text-mute">Nothing assigned yet.</div>}
            {assignments.map((x) => (
              <div key={x.id} className="row-item"><div className="min-w-0 flex-1"><b>{x.title}</b>{x.time_limit_minutes ? <span className="ml-2 rounded-xl px-2 py-0.5 text-[11px] text-brand-ink shadow-soft">Timed {x.time_limit_minutes} min</span> : null}
                <small className="block text-xs text-mute">{x.due_at ? `Due ${new Date(x.due_at).toLocaleDateString('en-GB')}` : 'No deadline'}
                  {grades.has(x.id) ? (grades.get(x.id) != null ? ` · Graded ${grades.get(x.id)}/100` : ' · Handed in') : ''}</small></div>
                <Link className="btn" to={`/class/${info.id}/assignment/${x.id}`}>Open</Link></div>
            ))}
          </section>
          <section className="card"><Title>Quizzes</Title>
            {quizzes.length === 0 && <div className="text-mute">No quizzes yet.</div>}
            {quizzes.map((q) => (
              <div key={q.id} className="row-item"><div className="min-w-0 flex-1"><b>{q.title}</b>{q.time_limit_minutes ? <span className="ml-2 rounded-xl px-2 py-0.5 text-[11px] text-brand-ink shadow-soft">CAT · {q.time_limit_minutes} min</span> : null}
                <small className="block text-xs text-mute">{best.has(q.id) ? `Best score ${best.get(q.id)}%` : 'Not tried yet'}</small></div>
                <Link className="btn" to={`/class/${info.id}/quiz/${q.id}`}>{best.has(q.id) ? 'Try again' : 'Start'}</Link></div>
            ))}
          </section>
          <section className="card"><Title>Class notes</Title>
            {notes.length === 0 && <div className="text-mute">No notes yet. Your tutor will add them here.</div>}
            {notes.map((n) => (
              <div key={n.id} className="row-item"><div className="min-w-0 flex-1"><b>{n.title}</b>
                {n.body && <small className="block whitespace-pre-wrap text-xs">{n.body}</small>}
                <small className="block text-xs text-mute">{new Date(n.created_at).toLocaleDateString('en-GB')}{n.file_name ? ` · ${n.file_name}` : ''}</small></div>
                {n.file_path && <button type="button" className="btn" onClick={() => void openFile(n.file_path!)}>Download</button>}</div>
            ))}
          </section>
        </div>
        <div>
          <section className="card"><Title>My attendance</Title>
            {att.total === 0 ? <div className="text-mute">No attendance taken yet.</div>
              : <div><b className="text-xl">{att.rate}%</b> <span className="text-xs text-mute">· {att.present} present, {att.late} late, {att.absent} absent</span></div>}
          </section>
          <section className="card"><Title>Courses</Title>
            {courses.length === 0 && <div className="text-mute">No courses assigned yet.</div>}
            {courses.map((c) => { const p = courseProgress(c, done); return (
              <div key={c.id} className="row-item"><span className="chip">{c.title.slice(0, 2)}</span>
                <div className="min-w-0 flex-1"><b>{c.title}</b><small className="block text-xs text-mute">{p.done} of {p.total} lessons</small>
                  <div className="bar"><i style={{ width: `${p.percent}%` }} /></div></div></div>); })}
            {courses.length > 0 && <Link className="btn mt-2 inline-block" to="/courses">Open my courses</Link>}
          </section>
        </div>
      </div>
    </div>
  );
}
