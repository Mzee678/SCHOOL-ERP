import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { courseProgress, uniqueCourses, type CourseWithLessons } from '../../lib/progress';
import { attendanceSummary, summarizeAssignments, type AttendanceStatus } from '../../lib/reports';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

interface Link { student_id: string; status: 'pending' | 'approved' | 'revoked'; student: { display_name: string; username: string } | null }

export default function FamilyHome() {
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [v, reload] = useReload();
  const [username, setUsername] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(async () => {
    const { data: rows, error: e } = await supabase.from('family_links').select('student_id,status,student:profiles!family_links_student_id_fkey(display_name,username)').eq('family_id', uid);
    if (e) throw new Error(e.message);
    return (rows ?? []) as unknown as Link[];
  }, [uid, v]);

  const request = async () => {
    setMsg(null);
    if (!username.trim()) return setMsg({ ok: false, text: "Type your child's username." });
    const { error: e } = await supabase.rpc('request_family_link', { p_username: username.trim() });
    if (e) return setMsg({ ok: false, text: e.message });
    setUsername(''); setMsg({ ok: true, text: 'Request sent. The school or tutor will approve it.' }); reload();
  };

  const approved = data?.filter((l) => l.status === 'approved') ?? [];
  const pending = data?.filter((l) => l.status === 'pending').length ?? 0;
  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Hello, {profile?.display_name}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">See how your children are doing.</p>
      <section className="card max-w-[560px]"><h2 className="mb-3 mt-0 text-sm font-semibold">Link a child</h2>
        <div className="flex gap-2">
          <input aria-label="Child's username" className="field !py-2.5" placeholder="Your child's username" maxLength={30} value={username} onChange={(e) => setUsername(e.target.value)} />
          <button type="button" className="btn btn-primary" onClick={() => void request()}>Send request</button>
        </div>
        <Status msg={msg} />
        {pending > 0 && <div className="text-xs text-mute">{pending} request(s) waiting for approval.</div>}
      </section>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {data && approved.length === 0 && <div className="card text-mute">No linked children yet. Send a request above, and you will see their progress once it is approved.</div>}
      {approved.map((l) => <ChildCard key={l.student_id} studentId={l.student_id} name={l.student?.display_name ?? 'Your child'} />)}
    </div>
  );
}

interface ClassRef { classes: { id: string; name: string } | null }
async function loadChild(sid: string) {
  const [cm, cc, pr, as, su, ach, at, pj] = await Promise.all([
    supabase.from('class_memberships').select('classes(id,name)').eq('student_id', sid),
    supabase.from('class_courses').select('class_id,courses(id,title,lessons(id))'),
    supabase.from('progress_records').select('lesson_id').eq('student_id', sid),
    supabase.from('assignments').select('id,title,class_id'),
    supabase.from('submissions').select('assignment_id,grade').eq('student_id', sid),
    supabase.from('user_achievements').select('achievements(title)').eq('user_id', sid),
    supabase.from('attendance').select('class_id,status').eq('student_id', sid),
    supabase.from('coding_projects').select('id,name,updated_at').eq('owner_id', sid).order('updated_at', { ascending: false }).limit(5),
  ]);
  const failed = [cm, cc, pr, as, su, ach, at, pj].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const classes = ((cm.data ?? []) as unknown as ClassRef[]).map((r) => r.classes).filter((c): c is { id: string; name: string } => !!c);
  const mine = new Set(classes.map((c) => c.id)); // a parent with two children must not see the other child's classes here
  return {
    classes,
    courses: uniqueCourses(((cc.data ?? []) as unknown as { class_id: string; courses: CourseWithLessons | null }[]).filter((r) => mine.has(r.class_id)).map((r) => r.courses)),
    done: new Set(((pr.data ?? []) as { lesson_id: string }[]).map((r) => r.lesson_id)),
    assignments: summarizeAssignments(((as.data ?? []) as { id: string; class_id: string }[]).filter((a) => mine.has(a.class_id)), (su.data ?? []) as { assignment_id: string; grade: number | null }[]),
    attendance: attendanceSummary(((at.data ?? []) as { class_id: string; status: AttendanceStatus }[]).filter((r) => mine.has(r.class_id))),
    badges: ((ach.data ?? []) as unknown as { achievements: { title: string } | null }[]).map((r) => r.achievements?.title ?? '').filter(Boolean),
    projects: (pj.data ?? []) as { id: string; name: string; updated_at: string }[],
  };
}

function ChildCard({ studentId, name }: { studentId: string; name: string }) {
  const { data, error } = useAsync(() => loadChild(studentId), [studentId]);
  return (
    <section className="card" aria-label={`Progress for ${name}`}>
      <h2 className="mb-1 mt-0 text-base font-semibold">{name}</h2>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data && (
        <>
          <div className="mb-3 text-xs text-mute">{data.classes.length === 0 ? 'Not in a class yet' : data.classes.map((c) => c.name).join(', ')}</div>
          <div className="mb-3 grid grid-cols-3 gap-3 max-md:grid-cols-1">
            <div className="rounded-2xl p-3 shadow-inset"><b className="block text-xl">{data.assignments.handedIn} of {data.assignments.total}</b><span className="text-xs text-mute">assignments handed in</span></div>
            <div className="rounded-2xl p-3 shadow-inset"><b className="block text-xl">{data.assignments.average === null ? '-' : `${data.assignments.average}/100`}</b><span className="text-xs text-mute">average grade</span></div>
            <div className="rounded-2xl p-3 shadow-inset"><b className="block text-xl">{data.attendance.rate === null ? '-' : `${data.attendance.rate}%`}</b><span className="text-xs text-mute">attendance{data.attendance.absent ? ` (${data.attendance.absent} absent)` : ''}</span></div>
          </div>
          {data.courses.map((c) => { const p = courseProgress(c, data.done); return (
            <div key={c.id} className="row-item"><span className="chip">{c.title.slice(0, 2)}</span><div className="min-w-0 flex-1"><b>{c.title}</b><small className="block text-xs text-mute">{p.done} of {p.total} lessons</small><div className="bar"><i style={{ width: `${p.percent}%` }} /></div></div></div>); })}
          {data.badges.length > 0 && <div className="mt-2">{data.badges.map((b) => <span key={b} className="mb-1.5 mr-1.5 inline-block rounded-xl px-3 py-1.5 text-xs shadow-soft">{b}</span>)}</div>}
          {data.projects.length > 0 && <div className="mt-2 text-xs text-mute">Recent projects: {data.projects.map((p) => p.name).join(', ')}</div>}
        </>
      )}
    </section>
  );
}
