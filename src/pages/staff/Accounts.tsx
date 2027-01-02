import { useState } from 'react';
import { useLocation, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import Register from './Register';
import EditPerson from '../../components/EditPerson';
import Reveal from '../../components/Reveal';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { credentialsCsv, parseLearnerLines, parseNameLines, type CreatedAccount } from '../../lib/accounts';
import { createAccounts, resetPassword } from '../../lib/api';
import { downloadText } from '../../lib/download';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

interface Person { id: string; username: string; display_name: string; role: string; is_active: boolean; student_profiles: { grade_level: number | null } | { grade_level: number | null }[] | null }
const gradeOf = (sp: Person['student_profiles']): string => String((Array.isArray(sp) ? sp[0] : sp)?.grade_level ?? '');
const ROLE_LABEL: Record<string, string> = { learner: 'Learners', tutor: 'Tutors', family: 'Parents', school: 'School administrators' };

export default function Accounts() {
  const { profile } = useAuth();
  const admin = profile?.role === 'admin';
  const preset = (useLocation().state ?? {}) as { role?: string; school?: string };
  const roles = admin ? ['learner', 'tutor', 'family', 'school'] : ['learner', 'tutor'];
  const [v, reload] = useReload();
  const [role, setRole] = useState(preset.role ?? 'learner');
  const [school, setSchool] = useState(preset.school ?? '');
  const [text, setText] = useState('');
  // The filters live in the address, so a link from the dashboard or from search lands on the right list.
  const [params, setParams] = useSearchParams();
  const roleParam = params.get('role') ?? '';
  const filter = roles.includes(roleParam) ? roleParam : '';
  const status = params.get('status') === 'active' || params.get('status') === 'inactive' ? (params.get('status') as string) : '';
  const search = params.get('q') ?? '';
  const setParam = (key: string, value: string) => setParams((prev) => { const n = new URLSearchParams(prev); if (value) n.set(key, value); else n.delete(key); return n; }, { replace: true });
  const clearFilters = () => setParams({}, { replace: true });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const [created, setCreated] = useState<CreatedAccount[]>([]);
  const [reset, setReset] = useState<{ name: string; password: string } | null>(null);
  const { data, error } = useAsync(async () => {
    const [p, s] = await Promise.all([
      supabase.from('profiles').select('id,username,display_name,role,is_active,student_profiles(grade_level)').neq('id', profile?.id ?? '').order('display_name').limit(500),
      admin ? supabase.from('schools').select('id,name').order('name') : Promise.resolve({ data: [], error: null }),
    ]);
    const failed = [p, s].find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { people: (p.data ?? []) as unknown as Person[], schools: (s.data ?? []) as { id: string; name: string }[] };
  }, [v, profile?.id, admin]);

  const create = async () => {
    setMsg(null); setReset(null);
    if (admin && ['learner', 'school'].includes(role) && !school) return setMsg({ ok: false, text: 'Choose a school.' });
    const parsed = role === 'learner' ? parseLearnerLines(text) : parseNameLines(text);
    if ('error' in parsed) return setMsg({ ok: false, text: parsed.error });
    setBusy(true);
    try {
      const results = await createAccounts(role, admin ? school || null : null, parsed.people);
      setCreated(results);
      const failed = results.filter((r) => !r.ok).length;
      setMsg({ ok: failed === 0, text: `${results.length - failed} account(s) created${failed ? `, ${failed} failed.` : '.'}` });
      setText(''); reload();
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    setBusy(false);
  };

  const setGrade = async (id: string, grade: string) => {
    if (!grade) return;
    const { error: e } = await supabase.rpc('set_student_grade', { p_student: id, p_grade: Number(grade) });
    setMsg(e ? { ok: false, text: e.message } : { ok: true, text: 'Grade saved.' });
  };
  const doReset = async (p: Person) => {
    if (!window.confirm(`Reset the password for ${p.display_name}?`)) return;
    try { setReset({ name: p.display_name, password: await resetPassword(p.id) }); setMsg({ ok: true, text: 'Password reset.' }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
  };
  const suspend = async (p: Person) => {
    const { error: e } = await supabase.rpc('admin_set_active', { p_user: p.id, p_active: !p.is_active });
    if (e) return setMsg({ ok: false, text: e.message });
    reload();
  };

  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (data?.people ?? []).filter((p) => (!filter || p.role === filter)
    && (!status || p.is_active === (status === 'active'))
    && words.every((w) => `${p.display_name} ${p.username}`.toLowerCase().includes(w)));
  const ok = created.filter((r) => r.ok);
  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Accounts</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Learners and tutors cannot sign themselves up. You create every account here. <Link to="/learners">Search, filter and export learners</Link></p>
      <Reveal label="Add accounts" startOpen={!!preset.role}>
      <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Create accounts</h2>
        <div className="mb-2.5 flex flex-wrap gap-2">
          <select aria-label="Account type" className="field !w-auto !py-2.5" value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
          {admin && role === 'school' && <select aria-label="School" className="field !w-auto !py-2.5" value={school} onChange={(e) => setSchool(e.target.value)}><option value="">School...</option>{data?.schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        </div>
        {role === 'learner' ? <Register embedded onDone={reload} /> : <>
        <label htmlFor="ac-text" className="mb-1 block text-xs text-mute">{role === 'learner' ? 'One learner per line: Name, grade (for example Amina Noor, 6)' : 'One name per line'}</label>
        <textarea id="ac-text" className="field mb-3 h-[110px]" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void create()}>Create accounts</button>
        </>}
        <Status msg={msg} />
        {ok.length > 0 && (
          <div className="mt-3"><h3 className="mb-1 text-sm font-semibold">Save these now. Passwords are shown only once.</h3>
            <div className="mb-2 text-xs text-mute">Each person must choose a new password when they first sign in.</div>
            <table className="w-full border-collapse text-[13px]"><thead><tr className="text-left"><th>Name</th><th>Username</th><th>Password</th></tr></thead>
              <tbody>{ok.map((r) => <tr key={r.username}><td>{r.name}</td><td><code>{r.username}</code></td><td><code>{r.password}</code></td></tr>)}</tbody></table>
            <button type="button" className="btn mt-2.5" onClick={() => downloadText('new-accounts.csv', credentialsCsv(ok))}>Download as CSV</button>
          </div>
        )}
        {created.filter((r) => !r.ok).map((r, i) => <div key={i} className="mt-1 text-[13px] text-err">{r.name}: {r.error}</div>)}
        {reset && <div className="mt-3" role="status"><b>New password for {reset.name}:</b> <code className="text-base">{reset.password}</code><div className="text-xs text-mute">Shown once. They must choose a new password when they sign in.</div></div>}
      </section>
      </Reveal>
      <section className="card">
        <div className="mb-3 flex flex-wrap items-center gap-2.5"><h2 className="m-0 mr-auto text-sm font-semibold">People</h2>
          <input type="search" aria-label="Search people" className="field !w-52 !py-2" placeholder="Search name or username" value={search} onChange={(e) => setParam('q', e.target.value)} />
          <select aria-label="Filter" className="field !w-auto !py-2" value={filter} onChange={(e) => setParam('role', e.target.value)}><option value="">Everyone</option>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
          <select aria-label="Status" className="field !w-auto !py-2" value={status} onChange={(e) => setParam('status', e.target.value)}><option value="">Any status</option><option value="active">Active</option><option value="inactive">Suspended</option></select>
          {(filter || status || search) && <button type="button" className="btn" onClick={clearFilters}>Clear filters</button>}</div>
        {data && <div className="mb-2 text-xs text-mute" role="status">{shown.length} {shown.length === 1 ? 'account matches' : 'accounts match'}{filter ? ` · ${ROLE_LABEL[filter]}` : ''}{status ? ` · ${status === 'active' ? 'Active' : 'Suspended'}` : ''}{search ? ` · “${search}”` : ''}</div>}
        {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
        {shown.map((p) => (
          <div key={p.id} className="row-item flex-wrap"><span className="chip">{p.display_name.slice(0, 2)}</span>
            <div className="min-w-0 flex-1"><b>{p.display_name}</b><small className="block text-xs text-mute">{p.username} · {p.role}{p.is_active ? '' : ' · suspended'}</small></div>
            {p.role === 'learner' && <select aria-label={`Grade for ${p.display_name}`} className="field !w-24 !py-2" value={gradeOf(p.student_profiles)} onChange={(e) => void setGrade(p.id, e.target.value)}><option value="">Grade</option>{Array.from({ length: 13 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g}</option>)}</select>}
            <EditPerson id={p.id} name={p.display_name} onDone={reload} />
            <button type="button" className="btn" aria-label={`Reset password for ${p.display_name}`} onClick={() => void doReset(p)}>Reset password</button>
            {admin && <button type="button" className="btn" aria-label={`${p.is_active ? 'Suspend' : 'Activate'} ${p.display_name}`} onClick={() => void suspend(p)}>{p.is_active ? 'Suspend' : 'Activate'}</button>}</div>
        ))}
        {data?.people.length === 0 && <div className="text-mute">Nobody here yet.</div>}
        {data && data.people.length > 0 && shown.length === 0 && <div className="text-mute">Nobody matches these filters.</div>}
      </section>
    </div>
  );
}
