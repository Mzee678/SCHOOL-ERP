import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { prettyCode } from '../../lib/classCode';
import { loadClassReports } from '../../lib/reportData';
import { attentionFor, matchPerson, memberProfile, type Person } from '../../lib/schoolSummary';
import { supabase } from '../../lib/supabase';
import type { Msg } from '../tutor/types';
import ReportsTable from './ReportsTable';

interface ClassRow { id: string; name: string; grade_level: number | null; profiles: { display_name: string } | null; class_memberships: unknown[]; class_codes: { code: string; is_active: boolean }[] }
type GradeEmbed = { grade_level: number | null } | { grade_level: number | null }[] | null;
interface RawPerson { id: string; username: string; display_name: string; role: string; is_active: boolean; student_profiles?: GradeEmbed }

const TABS = [{ id: 'people', label: 'People' }, { id: 'classes', label: 'Classes' }, { id: 'reports', label: 'Reports' }] as const;
type TabId = (typeof TABS)[number]['id'];
const LEARNER_PAGE = 50;

const toPerson = (r: RawPerson): Person => {
  const sp = Array.isArray(r.student_profiles) ? r.student_profiles[0] : r.student_profiles;
  return { id: r.id, username: r.username, display_name: r.display_name, role: r.role, is_active: r.is_active, grade: sp?.grade_level ?? null };
};
const unique = (list: Person[]): Person[] => [...new Map(list.map((p) => [p.id, p])).values()];

async function load(id: string) {
  const [sc, mem, ln, cl, st] = await Promise.all([
    supabase.from('schools').select('id,name').eq('id', id),
    supabase.from('school_memberships').select('*').eq('school_id', id),
    supabase.from('profiles').select('id,username,display_name,role,is_active,student_profiles!inner(grade_level,school_id)').eq('student_profiles.school_id', id).order('display_name').limit(1000),
    supabase.from('classes').select('id,name,grade_level,profiles!classes_tutor_id_fkey(display_name),class_memberships(student_id),class_codes(code,is_active)').eq('school_id', id).order('name'),
    supabase.from('profiles').select('id,username,display_name,role,is_active').in('role', ['tutor', 'school']).limit(1000),
  ]);
  const failed = [sc, mem, ln, cl, st].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const school = ((sc.data ?? []) as { id: string; name: string }[])[0] ?? null;
  const byId = new Map(((st.data ?? []) as RawPerson[]).map((r) => [r.id, toPerson(r)]));
  const members = (mem.data ?? []) as Record<string, unknown>[];
  const inRole = (role: string) => unique(members.filter((m) => m.member_role === role).map((m) => memberProfile(m, byId)).filter((p): p is Person => p !== null));
  return {
    school,
    admins: inRole('school_admin'),
    tutors: inRole('tutor'),
    learners: unique(((ln.data ?? []) as unknown as RawPerson[]).map(toPerson)),
    classes: (cl.data ?? []) as unknown as ClassRow[],
  };
}

function PersonRow({ p }: { p: Person }) {
  return (
    <div className="row-item"><span className="chip">{p.display_name.slice(0, 2)}</span>
      <div className="min-w-0 flex-1"><b>{p.display_name}</b><small className="block text-xs text-mute">{p.username}{p.is_active ? '' : ' · suspended'}</small></div>
      {p.grade != null && <span className="text-xs text-mute">Grade {p.grade}</span>}
    </div>
  );
}

function PeopleTab({ admins, tutors, learners }: { admins: Person[]; tutors: Person[]; learners: Person[] }) {
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const a = admins.filter((p) => matchPerson(q, p));
  const t = tutors.filter((p) => matchPerson(q, p));
  const l = learners.filter((p) => matchPerson(q, p));
  const shown = all || q ? l : l.slice(0, LEARNER_PAGE);
  const group = (title: string, list: Person[], total: number, empty: string, rows = list) => (
    <section className="card"><h2 className="mb-1 mt-0 text-sm font-semibold">{title} <span className="font-normal text-mute">({q ? `${list.length} of ${total}` : total})</span></h2>
      {rows.map((p) => <PersonRow key={p.id} p={p} />)}
      {list.length === 0 && <div className="py-2 text-mute">{q ? 'Nobody matches that search.' : empty}</div>}
    </section>
  );
  return (
    <div>
      <input aria-label="Search people" type="search" className="field mb-3.5 max-w-[360px] !py-2.5" placeholder="Search by name or username" value={q} onChange={(e) => setQ(e.target.value)} />
      {group('School administrators', a, admins.length, 'No administrator yet.')}
      {group('Tutors', t, tutors.length, 'No tutors yet.')}
      {group('Learners', l, learners.length, 'No learners yet.', shown)}
      {!all && !q && l.length > LEARNER_PAGE && <button type="button" className="btn mb-3.5" onClick={() => setAll(true)}>Show all {l.length} learners</button>}
    </div>
  );
}

function ClassesTab({ classes }: { classes: ClassRow[] }) {
  if (classes.length === 0) return <div className="card text-mute">No classes in this school yet.</div>;
  return (
    <div>
      {classes.map((c) => {
        const code = c.class_codes.find((k) => k.is_active)?.code;
        return (
          <section key={c.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div><b>{c.name}</b><div className="text-xs text-mute">{c.grade_level ? `Grade ${c.grade_level} · ` : ''}Tutor {c.profiles?.display_name ?? 'not set'} · {c.class_memberships.length} learner(s)</div></div>
            {code && <code aria-label={`Code for ${c.name}`} className="rounded-xl px-2.5 py-1.5 text-lg font-semibold tracking-widest shadow-inset">{prettyCode(code)}</code>}
          </section>
        );
      })}
    </div>
  );
}

function SchoolReports({ id, name }: { id: string; name: string }) {
  const { data, error } = useAsync(() => loadClassReports(id), [id]);
  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (!data) return <div className="text-mute">Loading...</div>;
  return <ReportsTable data={data} filename={`${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-report.csv`} />;
}

export default function SchoolPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const [v, reload] = useReload();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(() => load(id), [id, v]);
  const tab: TabId = TABS.find((t) => t.id === params.get('tab'))?.id ?? 'people';

  const goAdd = (role: string) => nav('/accounts', { state: { role, school: id } });
  const save = async () => {
    setMsg(null);
    const next = name.trim();
    if (next.length < 2) return setMsg({ ok: false, text: 'Give the school a name.' });
    const { data: rows, error: e } = await supabase.from('schools').update({ name: next }).eq('id', id).select('id');
    if (e) return setMsg({ ok: false, text: e.message });
    if (!rows || rows.length === 0) return setMsg({ ok: false, text: 'The name was not changed. Your account may not be allowed to edit schools yet.' });
    setEditing(false); reload();
  };

  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (!data) return <div className="text-mute">Loading...</div>;
  if (!data.school) return <div><Link to="/schools" className="text-xs text-accd">All schools</Link><div className="card mt-3 text-mute">That school was not found.</div></div>;

  const { school, admins, tutors, learners, classes } = data;
  const attention = attentionFor({ admins: admins.length, tutors: tutors.length, learners: learners.length, classes: classes.length, emptyClasses: classes.filter((c) => c.class_memberships.length === 0).length });
  const stats: [number, string][] = [[admins.length, 'Administrators'], [tutors.length, 'Tutors'], [learners.length, 'Learners'], [classes.length, 'Classes']];

  return (
    <div>
      <Link to="/schools" className="text-xs text-accd">All schools</Link>
      <div className="mb-1 mt-2 flex flex-wrap items-center gap-3">
        {editing ? (
          <>
            <input aria-label="School name" className="field max-w-[360px] !py-2.5" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <button type="button" className="btn btn-primary" onClick={() => void save()}>Save name</button>
            <button type="button" className="btn" onClick={() => { setEditing(false); setMsg(null); }}>Cancel</button>
          </>
        ) : (
          <>
            <h1 className="m-0 text-xl font-semibold">{school.name}</h1>
            <button type="button" className="btn" onClick={() => { setName(school.name); setEditing(true); setMsg(null); }}>Rename</button>
          </>
        )}
      </div>
      <Status msg={msg} />

      <div className="mb-3.5 grid grid-cols-4 gap-3 max-md:grid-cols-2">
        {stats.map(([n, label]) => <div key={label} className="card !mb-0 p-4"><b className="block text-[22px] font-semibold">{n}</b><span className="text-xs text-mute">{label}</span></div>)}
      </div>
      <div className="mb-3.5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => goAdd('learner')}>Add learners</button>
        <button type="button" className="btn" onClick={() => goAdd('tutor')}>Add a tutor</button>
        <button type="button" className="btn" onClick={() => goAdd('school')}>Create school administrator</button>
      </div>

      {attention.length > 0 && (
        <section className="card" aria-label="Needs attention"><h2 className="mb-1.5 mt-0 text-sm font-semibold">Needs attention</h2>
          <ul className="m-0 grid gap-1 pl-5 text-[13px] text-mute">{attention.map((a) => <li key={a}>{a}</li>)}</ul>
        </section>
      )}

      <div role="tablist" aria-label="School sections" className="mb-3.5 flex gap-2">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={tab === t.id} aria-controls="school-panel"
            onClick={() => setParams({ tab: t.id }, { replace: true })}
            className={`rounded-xl border-0 bg-panel px-4 py-2 text-[13px] font-semibold ${tab === t.id ? 'text-ink shadow-inset' : 'text-accd shadow-soft'}`}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id="school-panel" aria-labelledby={`tab-${tab}`}>
        {tab === 'people' && <PeopleTab admins={admins} tutors={tutors} learners={learners} />}
        {tab === 'classes' && <ClassesTab classes={classes} />}
        {tab === 'reports' && <SchoolReports id={school.id} name={school.name} />}
      </div>
    </div>
  );
}
