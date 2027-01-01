import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { formatDay } from '../../lib/format';
import { cleanCode, initials, suggestCode, validCode, type School } from '../../lib/schools';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

interface Who { display_name: string; username: string; is_active: boolean }
const TABS = ['Learners', 'Tutors', 'Classes', 'Performance'] as const;
const mean = (n: number[]) => (n.length ? Math.round(n.reduce((a, b) => a + b, 0) / n.length) : null);

async function load(id: string) {
  const info = await supabase.from('school_directory').select('*').eq('id', id).maybeSingle();
  if (info.error) throw new Error(info.error.message);
  const learnerCount = (active: boolean) => supabase.from('student_profiles').select('profiles!inner(is_active)', { count: 'exact', head: true }).eq('school_id', id).eq('profiles.is_active', active);
  const [on, off, learners, tutors, classes] = await Promise.all([
    learnerCount(true), learnerCount(false),
    supabase.from('student_profiles').select('grade_level,profiles!inner(display_name,username,is_active)').eq('school_id', id).limit(100),
    supabase.from('school_memberships').select('profiles!inner(display_name,username,is_active)').eq('school_id', id).eq('member_role', 'tutor'),
    supabase.from('classes').select('id,name,grade_level').eq('school_id', id).order('name'),
  ]);
  const ids = ((classes.data ?? []) as { id: string }[]).map((c) => c.id);
  const [subs, att] = await Promise.all([
    supabase.from('submissions').select('grade,assignments!inner(class_id)').in('assignments.class_id', ids),
    supabase.from('attendance').select('status').in('class_id', ids),
  ]);
  const failed = [on, off, learners, tutors, classes, subs, att].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const marks = (att.data ?? []) as { status: string }[];
  return {
    school: info.data as School | null,
    active: on.count ?? 0, inactive: off.count ?? 0,
    learners: (learners.data ?? []) as unknown as { grade_level: number | null; profiles: Who }[],
    tutors: (tutors.data ?? []) as unknown as { profiles: Who }[],
    classes: (classes.data ?? []) as { id: string; name: string; grade_level: number | null }[],
    grade: mean(((subs.data ?? []) as { grade: number | null }[]).flatMap((s) => (s.grade === null ? [] : [s.grade]))),
    attendance: mean(marks.map((m) => (m.status === 'absent' ? 0 : 100))),
  };
}

export default function SchoolProfile() {
  const { id = '' } = useParams();
  const [v, reload] = useReload();
  const { data, error } = useAsync(() => load(id), [id, v]);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Learners');
  const [form, setForm] = useState<{ name: string; code: string; contact_name: string; phone: string; email: string } | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);

  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (!data) return <div className="text-mute">Loading...</div>;
  const s = data.school;
  if (!s) return <div className="card text-mute">School not found. <Link to="/schools">Back to schools</Link></div>;

  const update = async (values: Record<string, unknown>) => {
    setMsg(null);
    const { data: rows, error: e } = await supabase.from('schools').update(values).eq('id', s.id).select('id');
    if (e) return setMsg({ ok: false, text: e.code === '23505' ? 'That code is already used.' : e.message });
    if (!rows?.length) return setMsg({ ok: false, text: 'Nothing was saved. Check your permissions.' });
    setForm(null); setMsg({ ok: true, text: 'Saved.' }); reload();
  };
  const save = () => {
    if (!form) return;
    if (form.name.trim().length < 2) return setMsg({ ok: false, text: 'Give the school a name.' });
    if (form.code && !validCode(form.code)) return setMsg({ ok: false, text: 'The code needs 2 to 8 letters or numbers.' });
    void update({ name: form.name.trim(), contact_name: form.contact_name.trim() || null, phone: form.phone.trim() || null, email: form.email.trim() || null, ...(!s.code && form.code ? { code: form.code } : {}) });
  };
  const toggle = () => { if (window.confirm(`${s.is_active ? 'Deactivate' : 'Activate'} ${s.name}?`)) void update({ is_active: !s.is_active }); };
  const person = (p: Who, extra = '') => <div key={p.username} className="border-t border-line py-2"><b>{p.display_name}</b><small className="block text-xs text-mute">{p.username}{extra}{p.is_active ? '' : ' · suspended'}</small></div>;
  const stats: [string, string | number][] = [['Learners', s.learners], ['Tutors', s.tutors], ['Classes', s.classes], ['Active learners', data.active], ['Inactive learners', data.inactive]];

  return (
    <div>
      <Link to="/schools" className="text-xs text-mute">← All schools</Link>
      <div className="my-3 flex flex-wrap items-center gap-3">
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full border border-line font-semibold">{initials(s.name)}</span>
        <div className="flex-1"><h1 className="m-0 text-xl font-semibold">{s.name}</h1>
          <div className="text-xs text-mute">{s.code ?? 'No code yet'} · {s.is_active ? 'Active' : 'Inactive'}{s.created_at ? ` · registered ${formatDay(s.created_at)}` : ''}</div>
          <div className="text-xs text-mute">{[s.contact_name, s.phone, s.email].filter(Boolean).join(' · ') || 'No contact details'}</div></div>
        <button type="button" className="btn" onClick={() => setForm({ name: s.name, code: s.code ?? suggestCode(s.name), contact_name: s.contact_name ?? '', phone: s.phone ?? '', email: s.email ?? '' })}>Edit</button>
        <button type="button" className="btn" onClick={toggle}>{s.is_active ? 'Deactivate' : 'Activate'}</button>
      </div>
      {form && <section className="card grid max-w-[640px] gap-2 sm:grid-cols-2">
        {(['name', 'code', 'contact_name', 'phone', 'email'] as const).map((k) => <input key={k} aria-label={k.replace('_', ' ')} placeholder={k.replace('_', ' ')} className="field !py-2.5" disabled={k === 'code' && !!s.code} value={form[k]} onChange={(e) => setForm({ ...form, [k]: k === 'code' ? cleanCode(e.target.value) : e.target.value })} />)}
        <div className="flex gap-2"><button type="button" className="btn btn-primary" onClick={save}>Save</button><button type="button" className="btn" onClick={() => setForm(null)}>Cancel</button></div>
      </section>}
      <Status msg={msg} />
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">{stats.map(([label, n]) => <div key={label} className="card !mb-0"><div className="text-xl font-semibold">{n}</div><div className="text-xs text-mute">{label}</div></div>)}</div>
      <div className="mb-3 flex flex-wrap gap-2">{TABS.map((t) => <button key={t} type="button" aria-pressed={tab === t} className={`btn ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      <section className="card">
        {tab === 'Learners' && (data.learners.length ? <>{data.learners.map((l) => person(l.profiles, l.grade_level ? ` · grade ${l.grade_level}` : ''))}{s.learners > data.learners.length && <p className="text-xs text-mute">Showing the first {data.learners.length} of {s.learners}.</p>}</> : <div className="text-mute">No learners yet.</div>)}
        {tab === 'Tutors' && (data.tutors.length ? data.tutors.map((t) => person(t.profiles)) : <div className="text-mute">No tutors yet.</div>)}
        {tab === 'Classes' && (data.classes.length ? data.classes.map((c) => <div key={c.id} className="border-t border-line py-2"><b>{c.name}</b>{c.grade_level ? <span className="text-xs text-mute"> · grade {c.grade_level}</span> : null}</div>) : <div className="text-mute">No classes yet.</div>)}
        {tab === 'Performance' && <div>Average grade: <b>{data.grade ?? '-'}</b><br />Attendance: <b>{data.attendance === null ? '-' : `${data.attendance}%`}</b></div>}
      </section>
    </div>
  );
}
