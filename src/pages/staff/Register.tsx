import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { credentialsCsv, type CreatedAccount } from '../../lib/accounts';
import { createAccounts } from '../../lib/api';
import { downloadText } from '../../lib/download';
import { fullName, parseRows, rowProblem, type Row } from '../../lib/register';
import { initials } from '../../lib/schools';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

const blank: Row = { first: '', second: '', gender: '', grade: '' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function printSheet(rows: CreatedAccount[], school: string) {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(`<style>body{font-family:sans-serif;color:#222}div{border:1px dashed #555;padding:12px;margin:8px 0;break-inside:avoid}</style>${rows.map((r) => `<div><b>${esc(r.name)}</b><br>${esc(school)}<br>Username: <code>${esc(r.username ?? '')}</code><br>Password: <code>${esc(r.password ?? '')}</code></div>`).join('')}`);
  w.document.close();
  w.print();
}

export default function Register({ embedded, onDone }: { embedded?: boolean; onDone?: () => void }) {
  const admin = useAuth().profile?.role === 'admin';
  const [school, setSchool] = useState('');
  const [one, setOne] = useState<Row>(blank);
  const [text, setText] = useState('');
  const [created, setCreated] = useState<CreatedAccount[]>([]);
  const [failures, setFailures] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(async () => {
    const r = await supabase.from('schools').select('id,name,code').order('name');
    if (r.error) throw new Error(r.error.message);
    return r.data as { id: string; name: string; code: string | null }[];
  }, []);

  // A school account only sees its own school, so there is nothing to choose.
  const chosen = data?.find((s) => s.id === (admin ? school : data[0]?.id));
  const parsed = parseRows(text);
  const rows = typeof parsed === 'string' ? [] : parsed;
  const seen = new Set<string>();
  const checked = rows.map((r) => {
    const key = `${fullName(r).toLowerCase()}|${r.grade}`;
    const duplicate = seen.has(key);
    seen.add(key);
    return { r, problem: rowProblem(r), duplicate };
  });

  const send = async (list: Row[]) => {
    setMsg(null); setFailures([]);
    if (!chosen) return setMsg({ ok: false, text: 'Choose a school.' });
    if (!chosen.code) return setMsg({ ok: false, text: 'Give this school a code on its profile first.' });
    setBusy(true);
    const good: CreatedAccount[] = [];
    const bad: { r: Row; why: string }[] = [];
    for (let i = 0; i < list.length; i += 20) {
      const chunk = list.slice(i, i + 20);
      try {
        const results = await createAccounts('learner', chosen.id, chunk.map((r) => ({ name: fullName(r), grade: Number(r.grade), gender: r.gender.toLowerCase() })));
        results.forEach((res, n) => (res.ok ? good.push(res) : bad.push({ r: chunk[n]!, why: res.error ?? 'Failed' })));
      } catch (e) { for (const r of chunk) bad.push({ r, why: e instanceof Error ? e.message : String(e) }); }
    }
    setCreated((prev) => [...prev, ...good]);
    setFailures(bad.map((b) => `${fullName(b.r)}: ${b.why}`));
    setMsg({ ok: bad.length === 0, text: `${good.length} registered${bad.length ? `, ${bad.length} failed` : ''}.` });
    setBusy(false);
    if (good.length) onDone?.();
    return bad.map((b) => b.r);
  };

  const addOne = async () => {
    const problem = rowProblem(one);
    if (problem) return setMsg({ ok: false, text: problem });
    const left = await send([one]);
    if (left && !left.length) setOne({ ...blank, grade: one.grade });
  };
  const addMany = async () => {
    const valid = checked.filter((c) => !c.problem).map((c) => c.r);
    const invalid = checked.filter((c) => c.problem).map((c) => c.r);
    const left = await send(valid);
    // Keep whatever did not register in the box, ready to correct and retry.
    if (left) setText([...invalid, ...left].map((r) => [r.first, r.second, r.gender, r.grade].join(',')).join('\n'));
  };

  const input = (k: 'first' | 'second', label: string) => <input aria-label={label} placeholder={label} className="field !py-2.5" maxLength={29} value={one[k]} onChange={(e) => setOne({ ...one, [k]: e.target.value })} />;

  return (
    <div>
      {!embedded && <><Link to="/accounts" className="text-xs text-mute">← Accounts</Link>
        <h1 className="mb-3 mt-2 text-xl font-semibold">Register learners</h1></>}
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {admin && <select aria-label="School" className="field mb-3 !w-auto !py-2.5" value={school} onChange={(e) => setSchool(e.target.value)}><option value="">School...</option>{data?.map((s) => <option key={s.id} value={s.id}>{s.name}{s.code ? '' : ' (no code)'}</option>)}</select>}
      <div className="grid gap-3 md:grid-cols-2">
        <section className="card grid content-start gap-2">
          {input('first', 'First name')}{input('second', 'Second name')}
          <select aria-label="Gender" className="field !py-2.5" value={one.gender} onChange={(e) => setOne({ ...one, gender: e.target.value })}><option value="">Gender...</option><option value="male">Male</option><option value="female">Female</option></select>
          <select aria-label="Grade" className="field !py-2.5" value={one.grade} onChange={(e) => setOne({ ...one, grade: e.target.value })}><option value="">Grade...</option>{Array.from({ length: 13 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void addOne()}>Register learner</button>
        </section>
        <section className="card" aria-label="Preview">
          <span aria-hidden className="grid h-14 w-14 place-items-center rounded-full border border-line font-semibold">{initials(fullName(one)) || '?'}</span>
          <p><b>{fullName(one) || 'New learner'}</b></p>
          <p className="text-[13px]">Gender: {one.gender || '-'}<br />School: {chosen?.name ?? '-'}<br />Grade: {one.grade || '-'}<br />Username: <code>{chosen?.code ? `${chosen.code}-####` : '-'}</code> (number set on saving)</p>
        </section>
      </div>
      <section className="card">
        <h2 className="mb-2 mt-0 text-sm font-semibold">Many learners</h2>
        <p className="text-xs text-mute">One per line: First name, Second name, Gender, Grade. Or upload a CSV (in Excel, use Save As and choose CSV).</p>
        <input type="file" accept=".csv,text/csv" aria-label="CSV file" className="mb-2 text-xs" onChange={(e) => { void e.target.files?.[0]?.text().then(setText); e.target.value = ''; }} />
        <textarea aria-label="Learners" className="field h-[120px]" value={text} onChange={(e) => setText(e.target.value)} />
        {typeof parsed === 'string' && <div role="alert" className="text-[13px] text-err">{parsed}</div>}
        {checked.map((c, i) => <div key={i} className={`text-xs ${c.problem ? 'text-err' : 'text-mute'}`}>{i + 1}. {fullName(c.r) || '(no name)'} · {c.r.gender} · grade {c.r.grade}{c.problem ? ` · ${c.problem}` : ''}{c.duplicate ? ' · possible duplicate' : ''}</div>)}
        <button type="button" className="btn btn-primary mt-2" disabled={busy || !checked.some((c) => !c.problem)} onClick={() => void addMany()}>Register {checked.filter((c) => !c.problem).length} valid</button>
      </section>
      <Status msg={msg} />
      {failures.map((f, i) => <div key={i} className="text-[13px] text-err">{f}</div>)}
      {created.length > 0 && <section className="card">
        <b className="text-sm">Save these now. Passwords are shown only once.</b>
        {created.map((r) => <div key={r.username} className="text-[13px]">{r.name} · <code>{r.username}</code> · <code>{r.password}</code></div>)}
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(created.map((r) => `${r.name}: ${r.username} / ${r.password}`).join('\n'))}>Copy</button>
          <button type="button" className="btn" onClick={() => downloadText('new-learners.csv', credentialsCsv(created))}>Download CSV</button>
          <button type="button" className="btn" onClick={() => printSheet(created, chosen?.name ?? '')}>Print login sheets</button>
        </div>
      </section>}
    </div>
  );
}
