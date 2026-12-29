import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

export default function Schools() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const setSearch = (v: string) => setParams((prev) => { const n = new URLSearchParams(prev); if (v) n.set('q', v); else n.delete('q'); return n; }, { replace: true });
  const [v, reload] = useReload();
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(async () => {
    const [sc, mem, sp, cl] = await Promise.all([
      supabase.from('schools').select('id,name').order('name'),
      supabase.from('school_memberships').select('school_id,member_role'),
      supabase.from('student_profiles').select('school_id'),
      supabase.from('classes').select('school_id'),
    ]);
    const failed = [sc, mem, sp, cl].find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { schools: (sc.data ?? []) as { id: string; name: string }[], mem: (mem.data ?? []) as { school_id: string; member_role: string }[], sp: (sp.data ?? []) as { school_id: string | null }[], cl: (cl.data ?? []) as { school_id: string | null }[] };
  }, [v]);

  const add = async () => {
    setMsg(null);
    if (name.trim().length < 2) return setMsg({ ok: false, text: 'Give the school a name.' });
    const { error: e } = await supabase.from('schools').insert({ name: name.trim() });
    if (e) return setMsg({ ok: false, text: e.message });
    setName(''); reload();
  };

  const mem = data?.mem ?? [];
  const sp = data?.sp ?? [];
  const cl = data?.cl ?? [];
  const needle = search.trim().toLowerCase();
  const shownSchools = (data?.schools ?? []).filter((s) => !needle || s.name.toLowerCase().includes(needle));

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Schools</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Each school only ever sees its own learners, tutors and classes.</p>
      <section className="card max-w-[560px]"><h2 className="mb-3 mt-0 text-sm font-semibold">Add a school</h2>
        <div className="flex gap-2"><input aria-label="School name" className="field !py-2.5" placeholder="School name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="button" className="btn btn-primary" onClick={() => void add()}>Add school</button></div>
        <Status msg={msg} />
      </section>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {data && data.schools.length > 0 && (
        <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
          <input type="search" aria-label="Search schools" className="field !w-64 !py-2.5" placeholder="Search schools" value={search} onChange={(e) => setSearch(e.target.value)} />
          {search && <button type="button" className="btn" onClick={() => setSearch('')}>Clear search</button>}
        </div>
      )}
      {data?.schools.length === 0 && <div className="card text-mute">No schools yet.</div>}
      {data && data.schools.length > 0 && shownSchools.length === 0 && <div className="card text-mute">No schools match "{search}".</div>}
      {shownSchools.map((s) => {
        const tutors = mem.filter((m) => m.school_id === s.id && m.member_role === 'tutor').length;
        const admins = mem.filter((m) => m.school_id === s.id && m.member_role === 'school_admin').length;
        return (
          <section key={s.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div><b>{s.name}</b><div className="text-xs text-mute">{tutors} tutor(s) · {sp.filter((x) => x.school_id === s.id).length} learner(s) · {cl.filter((x) => x.school_id === s.id).length} class(es){admins === 0 ? ' · no administrator yet' : ''}</div></div>
            <button type="button" className="btn" aria-label={`Create administrator for ${s.name}`} onClick={() => nav('/accounts', { state: { role: 'school', school: s.id } })}>Create school administrator</button>
          </section>
        );
      })}
    </div>
  );
}
