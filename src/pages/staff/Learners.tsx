import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import AssignClass from '../../components/AssignClass';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { learnerQuery, learnersCsv, sp, type Filters, type Learner } from '../../lib/directory';
import { credentialsCsv } from '../../lib/accounts';
import { resetPassword } from '../../lib/api';
import { printSheet } from '../../lib/printSheet';
import { downloadText } from '../../lib/download';
import { formatDay } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

const PAGE = 25;

export default function Learners() {
  const admin = useAuth().profile?.role === 'admin';
  const [params, setParams] = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';
  const f: Filters = { q: get('q'), school: get('school'), grade: get('grade'), status: get('status'), gender: get('gender'), from: get('from'), to: get('to'), sort: get('sort') || 'az' };
  const page = Math.max(1, Number(get('page')) || 1);
  const key = JSON.stringify(f);
  const set = (k: string, value: string) => setParams((prev) => {
    const n = new URLSearchParams(prev);
    if (value) n.set(k, value); else n.delete(k);
    if (k !== 'page') n.delete('page');
    return n;
  }, { replace: true });

  const [v, reload] = useReload();
  const [picked, setPicked] = useState<Map<string, Learner>>(new Map());
  const [msg, setMsg] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setPicked(new Map()), [key]);

  const { data, error } = useAsync(async () => {
    const [list, sc] = await Promise.all([learnerQuery(f).range((page - 1) * PAGE, page * PAGE - 1), supabase.from('schools').select('id,name').order('name')]);
    const failed = list.error ?? sc.error;
    if (failed) throw new Error(failed.message);
    return { rows: (list.data ?? []) as unknown as Learner[], total: list.count ?? 0, schools: (sc.data ?? []) as { id: string; name: string }[] };
  }, [key, page, v]);

  const names = new Map((data?.schools ?? []).map((s) => [s.id, s.name]));
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));
  const toggle = (l: Learner) => setPicked((prev) => { const n = new Map(prev); if (!n.delete(l.id)) n.set(l.id, l); return n; });
  const allOnPage = !!data?.rows.length && data.rows.every((l) => picked.has(l.id));
  const togglePage = () => setPicked((prev) => { const n = new Map(prev); for (const l of data?.rows ?? []) if (allOnPage) n.delete(l.id); else n.set(l.id, l); return n; });

  const exportAll = async () => {
    setMsg(null); setBusy(true);
    const all: Learner[] = [];
    for (let from = 0; ; from += 1000) {
      const { data: rows, error: e } = await learnerQuery(f).range(from, from + 999);
      if (e) { setMsg({ ok: false, text: e.message }); setBusy(false); return; }
      all.push(...((rows ?? []) as unknown as Learner[]));
      if ((rows?.length ?? 0) < 1000) break;
    }
    downloadText('learners.csv', learnersCsv(all, names));
    setBusy(false);
  };

  const setActive = async (active: boolean) => {
    if (!window.confirm(`${active ? 'Activate' : 'Suspend'} ${picked.size} learner(s)?`)) return;
    setBusy(true); setMsg(null);
    const failed: string[] = [];
    for (const l of picked.values()) {
      const { error: e } = await supabase.rpc('admin_set_active', { p_user: l.id, p_active: active });
      if (e) failed.push(`${l.display_name}: ${e.message}`);
    }
    setMsg(failed.length ? { ok: false, text: failed.join('; ') } : { ok: true, text: `${picked.size} learner(s) updated.` });
    setPicked(new Map()); setBusy(false); reload();
  };

  const printLogins = async () => {
    if (!window.confirm(`This gives ${picked.size} learner(s) NEW passwords. Their old ones stop working. Continue?`)) return;
    setBusy(true); setMsg(null);
    const done: { name: string; username: string; password: string; ok: boolean }[] = [];
    let failed = 0;
    for (const l of picked.values()) {
      try { done.push({ name: l.display_name, username: l.username, password: await resetPassword(l.id), ok: true }); } catch { failed++; }
    }
    // A file as well as the print window, so a blocked pop-up cannot lose the new passwords.
    if (done.length) { downloadText('logins.csv', credentialsCsv(done)); printSheet(done, ''); }
    setMsg({ ok: !failed, text: `${done.length} login(s) ready${failed ? `, ${failed} failed` : ''}.` });
    setBusy(false);
  };

  const select = (k: string, label: string, options: [string, string][]) => (
    <select aria-label={label} className="field !w-auto !py-2" value={k === 'sort' ? f.sort : get(k)} onChange={(e) => set(k, e.target.value)}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>
  );

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Learners</h1>
      <div className="my-3 flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Search learners" placeholder="Name or username" className="field !w-full !py-2 sm:!w-56" value={f.q} onChange={(e) => set('q', e.target.value)} />
        {admin && select('school', 'School', [['', 'All schools'], ...(data?.schools ?? []).map((s): [string, string] => [s.id, s.name])])}
        {select('grade', 'Grade', [['', 'All grades'], ...Array.from({ length: 13 }, (_, i): [string, string] => [String(i + 1), `Grade ${i + 1}`])])}
        {select('status', 'Status', [['', 'Any status'], ['active', 'Active'], ['inactive', 'Suspended']])}
        {select('gender', 'Gender', [['', 'Any gender'], ['male', 'Male'], ['female', 'Female']])}
        {select('sort', 'Sort', [['az', 'Name A–Z'], ['za', 'Name Z–A'], ['newest', 'Newest'], ['oldest', 'Oldest'], ['grade', 'Grade'], ['school', 'School']])}
        <label className="text-xs text-mute">From <input type="date" className="field !w-auto !py-2" value={f.from} onChange={(e) => set('from', e.target.value)} /></label>
        <label className="text-xs text-mute">To <input type="date" className="field !w-auto !py-2" value={f.to} onChange={(e) => set('to', e.target.value)} /></label>
        {params.size > 0 && <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span role="status" className="mr-auto text-xs text-mute">{data ? `${data.total} matching · ${picked.size} selected` : 'Loading...'}</span>
        <button type="button" className="btn" disabled={busy || !data?.total} onClick={() => void exportAll()}>Export all matching</button>
        {picked.size > 0 && <button type="button" className="btn" onClick={() => downloadText('selected-learners.csv', learnersCsv([...picked.values()], names))}>Export selected</button>}
        {picked.size > 0 && <button type="button" className="btn" disabled={busy} onClick={() => void printLogins()}>New passwords and print</button>}
        {admin && picked.size > 0 && <><button type="button" className="btn" disabled={busy} onClick={() => void setActive(true)}>Activate</button><button type="button" className="btn" disabled={busy} onClick={() => void setActive(false)}>Suspend</button></>}
      </div>
      {f.school && picked.size > 0 && <div className="mb-2 flex flex-wrap gap-2"><AssignClass school={f.school} users={[...picked.keys()]} /></div>}
      <Status msg={msg} />
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      <section className="card">
        {!!data?.rows.length && <label className="flex gap-2 pb-2 text-xs text-mute"><input type="checkbox" checked={allOnPage} onChange={togglePage} />Select this page</label>}
        {data?.rows.map((l) => (
          <div key={l.id} className="flex items-center gap-3 border-t border-line py-2">
            <input type="checkbox" aria-label={`Select ${l.display_name}`} checked={picked.has(l.id)} onChange={() => toggle(l)} />
            <div className="min-w-0 flex-1"><Link to={`/learners/${l.id}`}><b>{l.display_name}</b></Link>
              <small className="block text-xs text-mute">{l.username} · {names.get(sp(l)?.school_id ?? '') ?? 'No school'}{sp(l)?.grade_level ? ` · grade ${sp(l)?.grade_level}` : ''} · {formatDay(l.created_at)}{l.is_active ? '' : ' · suspended'}</small></div>
          </div>
        ))}
        {data?.rows.length === 0 && <div className="text-mute">No learners match.</div>}
      </section>
      {pages > 1 && <div className="flex items-center gap-3 text-xs text-mute">
        <button type="button" className="btn" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>Previous</button>Page {page} of {pages}
        <button type="button" className="btn" disabled={page >= pages} onClick={() => set('page', String(page + 1))}>Next</button></div>}
    </div>
  );
}
