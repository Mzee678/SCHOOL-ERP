import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAsync } from '../../hooks/useAsync';
import { supabase } from '../../lib/supabase';
import { courseProgress, pendingAssignments, uniqueCourses, type AssignmentLite, type CourseWithLessons } from '../../lib/progress';

interface ClassInfo { id: string; name: string; schools: { name: string } | null; profiles: { display_name: string } | null }
interface PendingAssignment extends AssignmentLite { class_id: string; classes: { name: string } | null }
interface HomeData {
  classes: ClassInfo[];
  courses: CourseWithLessons[];
  done: Set<string>;
  pending: PendingAssignment[];
  badges: string[];
}

async function loadHome(uid: string): Promise<HomeData> {
  const [cl, cc, pr, asg, sub, ach] = await Promise.all([
    supabase.from('class_memberships').select('classes(id,name,schools(name),profiles!classes_tutor_id_fkey(display_name))').eq('student_id', uid),
    supabase.from('class_courses').select('courses(id,title,lessons(id))'),
    supabase.from('progress_records').select('lesson_id').eq('student_id', uid),
    supabase.from('assignments').select('id,title,due_at,class_id,classes(name)').order('due_at', { ascending: true, nullsFirst: false }),
    supabase.from('submissions').select('assignment_id').eq('student_id', uid),
    supabase.from('user_achievements').select('achievements(title)').eq('user_id', uid),
  ]);
  const failed = [cl, cc, pr, asg, sub, ach].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return {
    classes: (cl.data as unknown as { classes: ClassInfo | null }[]).map((r) => r.classes).filter((c): c is ClassInfo => !!c),
    courses: uniqueCourses((cc.data as unknown as { courses: CourseWithLessons | null }[]).map((r) => r.courses)),
    done: new Set((pr.data ?? []).map((r) => r.lesson_id as string)),
    pending: pendingAssignments(asg.data as unknown as PendingAssignment[], new Set((sub.data ?? []).map((r) => r.assignment_id as string))),
    badges: (ach.data as unknown as { achievements: { title: string } | null }[]).map((r) => r.achievements?.title ?? '').filter(Boolean),
  };
}

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className="card !mb-0 p-4"><b className="block text-[22px] font-semibold">{value}</b><span className="text-xs text-mute">{label}</span></div>
);

export default function LearnerHome() {
  const { profile, flash, clearFlash } = useAuth();
  const uid = profile?.id ?? '';
  const { data, error, loading } = useAsync(() => loadHome(uid), [uid]);

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Hi, {profile?.display_name}! Ready to code?</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      {flash && <div role="status" className="mb-3 text-[13px] text-err">{flash} <button type="button" className="btn ml-2" onClick={clearFlash}>Dismiss</button></div>}
      {error && <div role="alert" className="mb-3 text-[13px] text-err">{error}</div>}
      {loading && <div className="text-mute">Loading...</div>}
      {data && (
        <>
          <div className="mb-3.5 grid grid-cols-4 gap-3 max-lg:grid-cols-2">
            <Stat value={data.classes.length} label="My classes" />
            <Stat value={data.courses.length} label="Courses" />
            <Stat value={data.done.size} label="Lessons done" />
            <Stat value={data.badges.length} label="Badges" />
          </div>
          <div className="grid grid-cols-[1fr_320px] gap-4 max-lg:grid-cols-1">
            <div>
              <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Continue learning</h2>
                {data.courses.length === 0 && <div className="text-mute">No courses yet. Your tutor will add courses to your class.</div>}
                {data.courses.map((c) => { const p = courseProgress(c, data.done); return (
                  <div key={c.id} className="row-item"><span className="chip">{c.title.slice(0, 2)}</span>
                    <div className="min-w-0 flex-1"><b>{c.title}</b><small className="block text-xs text-mute">{p.done} of {p.total} lessons</small>
                      <div className="bar"><i style={{ width: `${p.percent}%` }} /></div></div></div>); })}
              </section>
              <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Pending assignments</h2>
                {data.pending.length === 0 && <div className="text-mute">Nothing due. Nice.</div>}
                {data.pending.map((a) => (
                  <div key={a.id} className="row-item"><div className="min-w-0 flex-1"><b>{a.title}</b>
                    <small className="block text-xs text-mute">{a.classes?.name} · {a.due_at ? `Due ${new Date(a.due_at).toLocaleDateString('en-GB')}` : 'No deadline'}</small></div>
                    <Link className="btn" to={`/class/${a.class_id}/assignment/${a.id}`}>Open</Link></div>))}
              </section>
            </div>
            <div>
              <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">My classes</h2>
                {data.classes.length === 0 && <div className="text-mute">You have not joined a class yet.</div>}
                {data.classes.map((c) => (
                  <div key={c.id} className="row-item"><span className="chip">{c.name.slice(0, 2)}</span>
                    <div className="min-w-0 flex-1"><b>{c.name}</b><small className="block text-xs text-mute">Tutor {c.profiles?.display_name}{c.schools ? ` · ${c.schools.name}` : ''}</small></div>
                    <Link className="btn" to={`/class/${c.id}`}>Open</Link></div>))}
              </section>
              <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Achievements</h2>
                {data.badges.length === 0 ? <div className="text-mute">Finish a lesson or save a project to earn your first badge.</div>
                  : data.badges.map((b) => <span key={b} className="mb-1.5 mr-1.5 inline-block rounded-xl bg-panel px-3 py-1.5 text-xs shadow-soft">{b}</span>)}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
