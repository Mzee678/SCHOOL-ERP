import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { prettyCode } from '../../lib/classCode';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

interface Row { id: string; name: string; grade_level: number | null; status: string; schools: { name: string } | null; profiles: { display_name: string } | null; class_memberships: { student_id: string }[]; class_codes: { code: string; is_active: boolean }[] }

export default function StaffClasses() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const setSearch = (v: string) => setParams((prev) => { const n = new URLSearchParams(prev); if (v) n.set('q', v); else n.delete('q'); return n; }, { replace: true });
  const { profile } = useAuth();
  const admin = profile?.role === 'admin';
  const [v, reload] = useReload();
  const [name, setName] = useState('');
  const [tutor, setTutor] = useState('');
  const [grade, setGrade] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(async () => {
    const [cl, tu] = await Promise.all([
      supabase.from('classes').select('id,name,grade_level,status,schools(name),profiles!classes_tutor_id_fkey(display_name),class_memberships(student_id),class_codes(code,is_active)').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id,display_name').eq('role', 'tutor').order('display_name'),
    ]);
    const failed = [cl, tu].find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { classes: (cl.data ?? []) as unknown as Row[], tutors: (tu.data ?? []) as { id: string; display_name: string }[] };
  }, [v]);

  const create = async () => {
    setMsg(null);
    const { error: e } = await supabase.rpc('create_class', { p_name: name, p_grade: grade ? Number(grade) : null, p_tutor: tutor || null });
    if (e) return setMsg({ ok: false, text: e.message });
    setName(''); setTutor(''); setGrade(''); reload();
  };
  const rotate = async (id: string) => {
    const { error: e } = await supabase.rpc('rotate_class_code', { p_class: id });
    if (e) return setMsg({ ok: false, text: e.message });
    reload();
  };

  const needle = search.trim().toLowerCase();
  const shownClasses = (data?.classes ?? []).filter((c) => !needle || c.name.toLowerCase().includes(needle));

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Classes</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{admin ? 'Every class on the platform.' : 'Every class in your school.'} Tutors open their own classes to change settings and notes.</p>
      <section className="card max-w-[680px]"><h2 className="mb-3 mt-0 text-sm font-semibold">New class</h2>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Class name" className="field !w-auto min-w-36 flex-1 !py-2.5" placeholder="Class name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <select aria-label="Tutor" className="field !w-auto !py-2.5" value={tutor} onChange={(e) => setTutor(e.target.value)}><option value="">Tutor...</option>{data?.tutors.map((t) => <option key={t.id} value={t.id}>{t.display_name}</option>)}</select>
          <select aria-label="Grade" className="field !w-auto !py-2.5" value={grade} onChange={(e) => setGrade(e.target.value)}><option value="">Grade</option>{Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g}</option>)}</select>
          <button type="button" className="btn btn-primary" onClick={() => void create()}>Create</button>
        </div>
        <Status msg={msg} />
      </section>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {data && data.classes.length > 0 && (
        <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
          <input type="search" aria-label="Search classes" className="field !w-64 !py-2.5" placeholder="Search classes" value={search} onChange={(e) => setSearch(e.target.value)} />
          {search && <button type="button" className="btn" onClick={() => setSearch('')}>Clear search</button>}
        </div>
      )}
      {data?.classes.length === 0 && <div className="card text-mute">No classes yet.</div>}
      {data && data.classes.length > 0 && shownClasses.length === 0 && <div className="card text-mute">No classes match "{search}".</div>}
      {shownClasses.map((c) => {
        const code = c.class_codes.find((k) => k.is_active)?.code;
        return (
          <section key={c.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div><b>{c.name}</b><div className="text-xs text-mute">{c.grade_level ? `Grade ${c.grade_level} · ` : ''}Tutor {c.profiles?.display_name}{c.schools ? ` · ${c.schools.name}` : ''} · {c.class_memberships.length} learner(s){c.status === 'archived' ? ' · archived' : ''}</div></div>
            <div className="flex items-center gap-2.5">{code && <code aria-label={`Code for ${c.name}`} className="rounded-xl px-2.5 py-1.5 text-lg font-semibold tracking-widest shadow-inset">{prettyCode(code)}</code>}
              <button type="button" className="btn" aria-label={`New code for ${c.name}`} onClick={() => void rotate(c.id)}>New code</button></div>
          </section>
        );
      })}
    </div>
  );
}
