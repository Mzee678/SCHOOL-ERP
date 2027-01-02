import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAsync } from '../hooks/useAsync';
import { supabase } from '../lib/supabase';

const AVATARS = ['', '👦', '👧', '🦁', '🐘', '🦒', '🚀', '⭐'];
type Row = Record<string, any>;

export default function LearnerExtras({ id, admin, active, school }: { id: string; admin: boolean; active: boolean; school: string }) {
  const nav = useNavigate();
  const [v, setV] = useState(0);
  const [note, setNote] = useState('');
  const { data } = useAsync(async () => {
    const results = await Promise.all([
      supabase.from('class_memberships').select('classes(name)').eq('student_id', id),
      supabase.from('coding_projects').select('name,language').eq('owner_id', id),
      supabase.from('submissions').select('grade,assignments(title)').eq('student_id', id),
      supabase.from('quiz_attempts').select('score,quizzes(title)').eq('student_id', id),
      supabase.from('profiles').select('avatar').eq('id', id),
      supabase.from('schools').select('id,name').order('name'),
    ]);
    return results.map((r) => ({ rows: (r.data ?? []) as Row[], error: r.error?.message }));
  }, [id, v, school]);
  if (!data) return null;

  const run = async (fn: string, args: Row, done: () => void) => {
    const r = await supabase.rpc(fn, args);
    setNote(r.error ? r.error.message : 'Saved.');
    if (!r.error) done();
  };
  const refresh = () => setV((n) => n + 1);
  const lines: ((r: Row) => string)[] = [
    (r) => r.classes?.name ?? 'Class',
    (r) => `${r.name} (${r.language})`,
    (r) => `${r.assignments?.title ?? 'Assignment'} · ${r.grade ?? 'not graded'}`,
    (r) => `${r.quizzes?.title ?? 'Quiz'} · score ${r.score ?? '-'}`,
  ];

  return (
    <section className="card max-w-[560px] text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <label>Avatar <select className="field !w-24 !py-2" value={data[4]?.rows[0]?.avatar ?? ''} onChange={(e) => void run('set_avatar', { p_user: id, p_avatar: e.target.value }, refresh)}>{AVATARS.map((a) => <option key={a} value={a}>{a || 'Initials'}</option>)}</select></label>
        {admin && <label>School <select className="field !w-auto !py-2" value={school} onChange={(e) => window.confirm('Move this learner? They leave their current classes. The username stays the same.') && void run('move_learner', { p_user: id, p_school: e.target.value }, () => window.location.reload())}>{data[5]?.rows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
        {admin && !active && <button type="button" className="btn text-err" onClick={() => window.confirm('Delete this account for good?') && void run('delete_unused_learner', { p_user: id }, () => nav('/learners'))}>Delete account</button>}
      </div>
      {note && <p role="status">{note}</p>}
      {['Classes', 'Projects', 'Assignments', 'Quizzes'].map((title, i) => (
        <div key={title}><h2 className="mb-1 mt-3 text-sm font-semibold">{title}</h2>
          {data[i]?.error ? <div className="text-err">{data[i]?.error}</div> : data[i]?.rows.length ? data[i]?.rows.map((r, n) => <div key={n}>{lines[i]!(r)}</div>) : <div className="text-mute">None to show</div>}</div>
      ))}
    </section>
  );
}
