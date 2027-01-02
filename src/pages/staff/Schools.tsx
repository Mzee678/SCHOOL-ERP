import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Reveal from '../../components/Reveal';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { cleanCode, initials, suggestCode, validCode, type School } from '../../lib/schools';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';

const PAGE = 10;
const SORTS = { az: ['name', true], za: ['name', false], most: ['learners', false], least: ['learners', true] } as const;

export default function Schools() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const sort = (params.get('sort') ?? 'az') as keyof typeof SORTS;
  const page = Math.max(1, Number(params.get('page')) || 1);
  const set = (key: string, value: string) => setParams((prev) => {
    const n = new URLSearchParams(prev);
    if (value) n.set(key, value); else n.delete(key);
    if (key !== 'page') n.delete('page');
    return n;
  }, { replace: true });

  const [v, reload] = useReload();
  const [form, setForm] = useState({ name: '', code: '', contact_name: '', phone: '', email: '' });
  const [edited, setEdited] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);

  const { data, error } = useAsync(async () => {
    const [col, asc] = SORTS[sort] ?? SORTS.az;
    let query = supabase.from('school_directory').select('*', { count: 'exact' });
    const needle = q.replace(/[,()%*\\]/g, ' ').trim();
    if (needle) query = query.or(`name.ilike.%${needle}%,code.ilike.%${needle}%`);
    if (status) query = query.eq('is_active', status === 'active');
    const [list, codes] = await Promise.all([
      query.order(col, { ascending: asc }).order('id').range((page - 1) * PAGE, page * PAGE - 1),
      supabase.from('schools').select('code'),
    ]);
    const failed = list.error ?? codes.error;
    if (failed) throw new Error(failed.message);
    return { rows: (list.data ?? []) as School[], total: list.count ?? 0, taken: ((codes.data ?? []) as { code: string | null }[]).flatMap((c) => (c.code ? [c.code] : [])) };
  }, [v, q, status, sort, page]);

  const code = edited ? form.code : suggestCode(form.name, data?.taken);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE));

  const add = async () => {
    setMsg(null);
    if (form.name.trim().length < 2) return setMsg({ ok: false, text: 'Give the school a name.' });
    if (!validCode(code)) return setMsg({ ok: false, text: 'The code needs 2 to 8 letters or numbers.' });
    const { error: e } = await supabase.from('schools').insert({ name: form.name.trim(), code, contact_name: form.contact_name.trim() || null, phone: form.phone.trim() || null, email: form.email.trim() || null });
    if (e) return setMsg({ ok: false, text: e.code === '23505' ? `The code ${code} is already used.` : e.message });
    setForm({ name: '', code: '', contact_name: '', phone: '', email: '' }); setEdited(false);
    setMsg({ ok: true, text: 'School added.' }); reload();
  };

  const field = (key: 'name' | 'contact_name' | 'phone' | 'email', label: string) => (
    <input aria-label={label} placeholder={label} className="field !py-2.5" maxLength={80} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
  );

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Schools</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Each school only ever sees its own learners, tutors and classes.</p>
      <Reveal label="Add school">
      <section className="card max-w-[640px]"><h2 className="mb-3 mt-0 text-sm font-semibold">Add a school</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {field('name', 'School name')}
          <input aria-label="School code" placeholder="School code" className="field !py-2.5" value={code} onChange={(e) => { setEdited(e.target.value !== ''); setForm({ ...form, code: cleanCode(e.target.value) }); }} />
          {field('contact_name', 'Contact person')}{field('phone', 'Phone')}{field('email', 'Email')}
          <button type="button" className="btn btn-primary" onClick={() => void add()}>Add school</button>
        </div>
        <Status msg={msg} />
      </section>
      </Reveal>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <input type="search" aria-label="Search schools" className="field !w-full !py-2.5 sm:!w-64" placeholder="Search name or code" value={q} onChange={(e) => set('q', e.target.value)} />
        <select aria-label="Status" className="field !w-auto !py-2" value={status} onChange={(e) => set('status', e.target.value)}><option value="">Any status</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        <select aria-label="Sort" className="field !w-auto !py-2" value={sort} onChange={(e) => set('sort', e.target.value)}><option value="az">Name A–Z</option><option value="za">Name Z–A</option><option value="most">Most learners</option><option value="least">Fewest learners</option></select>
        {(q || status || sort !== 'az') && <button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}
      </div>
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data && data.rows.length === 0 && <div className="card text-mute">No schools found.</div>}
      {data?.rows.map((s) => (
        <section key={s.id} className="card flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full border border-line text-xs font-semibold">{initials(s.name)}</span>
            <div><Link to={`/schools/${s.id}`}><b>{s.name}</b></Link>
              <div className="text-xs text-mute">{s.code ?? 'No code yet'} · {s.tutors} tutor(s) · {s.learners} learner(s) · {s.classes} class(es){s.is_active ? '' : ' · inactive'}{s.admins === 0 ? ' · no administrator yet' : ''}</div></div>
          </div>
          <button type="button" className="btn" aria-label={`Create administrator for ${s.name}`} onClick={() => nav('/accounts', { state: { role: 'school', school: s.id } })}>Create school administrator</button>
        </section>
      ))}
      {pages > 1 && <div className="flex items-center gap-3 text-xs text-mute">
        <button type="button" className="btn" disabled={page <= 1} onClick={() => set('page', String(page - 1))}>Previous</button>
        Page {page} of {pages}
        <button type="button" className="btn" disabled={page >= pages} onClick={() => set('page', String(page + 1))}>Next</button>
      </div>}
    </div>
  );
}
