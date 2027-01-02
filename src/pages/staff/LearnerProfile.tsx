import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import EditPerson from '../../components/EditPerson';
import LearnerExtras from '../../components/LearnerExtras';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { sp, learnersCsv, type Learner } from '../../lib/directory';
import { resetPassword } from '../../lib/api';
import { downloadText } from '../../lib/download';
import { formatDay } from '../../lib/format';
import { initials } from '../../lib/schools';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

export default function LearnerProfile() {
  const { id = '' } = useParams();
  const admin = useAuth().profile?.role === 'admin';
  const [v, reload] = useReload();
  const [msg, setMsg] = useState<Msg | null>(null);
  const [password, setPassword] = useState('');
  const { data, error } = useAsync(async () => {
    const p = await supabase.from('learner_directory').select('*').eq('id', id).maybeSingle();
    if (p.error) throw new Error(p.error.message);
    const learner = p.data as unknown as Learner | null;
    const schoolId = learner ? sp(learner)?.school_id : null;
    const sc = schoolId ? await supabase.from('schools').select('name').eq('id', schoolId).maybeSingle() : null;
    const log = await supabase.from('account_activity').select('id,action,at').eq('user_id', id).order('at', { ascending: false }).limit(20);
    return { log: (log.data ?? []) as { id: number; action: string; at: string }[], learner, schoolId: schoolId ?? '', school: (sc?.data as { name: string } | null)?.name ?? '' };
  }, [id, v]);

  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (!data) return <div className="text-mute">Loading...</div>;
  const l = data.learner;
  if (!l) return <div className="card text-mute">Learner not found. <Link to="/learners">Back to learners</Link></div>;

  const run = async (name: 'admin_set_active' | 'set_student_grade', args: Record<string, unknown>) => {
    const { error: e } = await supabase.rpc(name, args);
    setMsg(e ? { ok: false, text: e.message } : { ok: true, text: 'Saved.' });
    if (!e) reload();
  };
  const reset = async () => {
    if (!window.confirm(`Reset the password for ${l.display_name}?`)) return;
    try { setPassword(await resetPassword(l.id)); setMsg({ ok: true, text: 'Password reset.' }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
  };

  return (
    <div>
      <Link to="/learners" className="text-xs text-mute">← All learners</Link>
      <section className="card mt-3 max-w-[560px]">
        <div className="flex items-center gap-3"><span aria-hidden className="grid h-12 w-12 place-items-center rounded-full border border-line font-semibold">{initials(l.display_name)}</span>
          <div><h1 className="m-0 text-xl font-semibold">{l.display_name}</h1><div className="text-xs text-mute">{l.username}</div></div></div>
        <p className="text-[13px]">School: {data.school || '-'}<br />Status: {l.is_active ? 'Active' : 'Suspended'}<br />Registered: {formatDay(l.created_at)}</p>
        <label className="text-[13px]">Grade <select className="field !w-24 !py-2" value={sp(l)?.grade_level ?? ''} onChange={(e) => e.target.value && void run('set_student_grade', { p_student: l.id, p_grade: Number(e.target.value) })}><option value="">-</option>{Array.from({ length: 13 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label>
        <div className="mt-3 flex flex-wrap gap-2">
          <EditPerson id={l.id} name={l.display_name} onDone={reload} />
          <button type="button" className="btn" onClick={() => void reset()}>Reset password</button>
          {admin && <button type="button" className="btn" onClick={() => window.confirm(`${l.is_active ? 'Suspend' : 'Activate'} ${l.display_name}?`) && void run('admin_set_active', { p_user: l.id, p_active: !l.is_active })}>{l.is_active ? 'Suspend' : 'Activate'}</button>}
          <button type="button" className="btn" onClick={() => downloadText(`${l.username}.csv`, learnersCsv([l], new Map([[data.schoolId, data.school]])))}>Export</button>
        </div>
        <Status msg={msg} />
        {password && <div role="status"><b>New password:</b> <code>{password}</code><div className="text-xs text-mute">Shown once. Copy it now.</div></div>}
      </section>
      <LearnerExtras id={l.id} admin={admin} active={l.is_active} school={data.schoolId} />
      {data.log.length > 0 && <section className="card max-w-[560px]"><h2 className="mt-0 text-sm font-semibold">History</h2>{data.log.map((a) => <div key={a.id} className="text-xs text-mute">{formatDay(a.at)} · {a.action}</div>)}</section>}
    </div>
  );
}
