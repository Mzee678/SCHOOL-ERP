import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import GrowthChart from '../../components/GrowthChart';
import { useAsync } from '../../hooks/useAsync';
import { activeShare, growthSeries, latestActivity, type ActivityItem } from '../../lib/adminStats';
import { formatDay, formatWhen } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import ParentRequests from '../tutor/ParentRequests';

const head = { count: 'exact' as const, head: true };
const GROWTH_LIMIT = 10000;
const none = Promise.resolve({ count: null, data: null, error: null });

type One<T> = T | T[] | null | undefined;
const first = <T,>(v: One<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

interface School { id: string; name: string; created_at?: string | null }
interface RecentLearner { id: string; display_name: string; username: string; created_at: string; student_profiles?: One<{ school_id: string | null; grade_level: number | null }> }
interface Submission { id: string; assignment_id: string; submitted_at: string; profiles?: One<{ display_name: string }>; title?: string }

/** Schools newest first when the table records when each was made; otherwise A to Z. */
async function loadSchools(): Promise<{ rows: School[]; dated: boolean }> {
  const dated = await supabase.from('schools').select('id,name,created_at').order('created_at', { ascending: false });
  if (!dated.error) return { rows: (dated.data ?? []) as School[], dated: true };
  const plain = await supabase.from('schools').select('id,name').order('name');
  if (plain.error) throw new Error(plain.error.message);
  return { rows: (plain.data ?? []) as School[], dated: false };
}

/** The extra panels. If any one of them cannot be loaded the dashboard still works, so each falls back to empty. */
async function loadExtras() {
  const [growth, learners, accounts, projects, classes, subs] = await Promise.all([
    supabase.from('profiles').select('created_at').eq('role', 'learner').order('created_at').limit(GROWTH_LIMIT),
    supabase.from('profiles').select('id,display_name,username,created_at,student_profiles(school_id,grade_level)').eq('role', 'learner').order('created_at', { ascending: false }).limit(5),
    supabase.from('profiles').select('id,display_name,role,created_at').order('created_at', { ascending: false }).limit(8),
    supabase.from('coding_projects').select('id,name,updated_at,profiles(display_name)').order('updated_at', { ascending: false }).limit(8),
    supabase.from('classes').select('id,name,created_at').order('created_at', { ascending: false }).limit(5),
    supabase.from('submissions').select('id,assignment_id,submitted_at,profiles(display_name)').not('submitted_at', 'is', null).order('submitted_at', { ascending: false }).limit(5),
  ]);
  const submissions = (subs.error ? [] : (subs.data ?? [])) as unknown as Submission[];
  const ids = [...new Set(submissions.map((s) => s.assignment_id))];
  const titles = new Map<string, string>();
  if (ids.length > 0) {
    const a = await supabase.from('assignments').select('id,title').in('id', ids);
    if (!a.error) for (const r of (a.data ?? []) as { id: string; title: string }[]) titles.set(r.id, r.title);
  }
  const activity: ActivityItem[] = [
    ...((accounts.error ? [] : accounts.data ?? []) as { id: string; display_name: string; role: string; created_at: string }[]).map((a) => ({ id: `a${a.id}`, when: a.created_at, kind: 'account' as const, text: `${a.display_name} was registered as ${a.role === 'family' ? 'a parent' : `a ${a.role}`}` })),
    ...((projects.error ? [] : projects.data ?? []) as unknown as { id: string; name: string; updated_at: string; profiles?: One<{ display_name: string }> }[]).map((p) => ({ id: `p${p.id}`, when: p.updated_at, kind: 'project' as const, text: `${first(p.profiles)?.display_name ?? 'A learner'} saved the project ${p.name}` })),
    ...((classes.error ? [] : classes.data ?? []) as { id: string; name: string; created_at: string }[]).map((c) => ({ id: `c${c.id}`, when: c.created_at, kind: 'class' as const, text: `The class ${c.name} was created` })),
  ];
  return {
    growth: growthSeries(((growth.error ? [] : growth.data ?? []) as { created_at: string }[]).map((r) => r.created_at)),
    truncated: !growth.error && (growth.data ?? []).length >= GROWTH_LIMIT,
    learners: (learners.error ? [] : (learners.data ?? [])) as unknown as RecentLearner[],
    activity: latestActivity(activity, 8),
    submissions: submissions.map((s) => ({ ...s, title: titles.get(s.assignment_id) })),
  };
}

async function load(admin: boolean) {
  const [sc, tu, le, fa, cl, pj, act, ina, sp, schools] = await Promise.all([
    admin ? supabase.from('schools').select('*', head) : none,
    supabase.from('profiles').select('*', head).eq('role', 'tutor'),
    supabase.from('profiles').select('*', head).eq('role', 'learner'),
    admin ? supabase.from('profiles').select('*', head).eq('role', 'family') : none,
    supabase.from('classes').select('*', head),
    supabase.from('coding_projects').select('*', head),
    supabase.from('profiles').select('*', head).eq('is_active', true),
    supabase.from('profiles').select('*', head).eq('is_active', false),
    supabase.from('student_profiles').select('school_id'),
    loadSchools(),
  ]);
  const failed = [sc, tu, le, fa, cl, pj, act, ina, sp].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return {
    counts: { schools: sc.count ?? 0, tutors: tu.count ?? 0, learners: le.count ?? 0, parents: fa.count ?? 0, classes: cl.count ?? 0, projects: pj.count ?? 0, active: act.count ?? 0, inactive: ina.count ?? 0 },
    schools,
    learnersBySchool: (sp.data ?? []) as { school_id: string | null }[],
    extras: await loadExtras(),
  };
}

function Stat({ value, label, to }: { value: number; label: string; to?: string }) {
  const inner = <><b className="block text-[22px] font-semibold">{value}</b><span className="text-xs text-mute">{label}</span></>;
  return to
    ? <Link to={to} aria-label={`${value} ${label}`} className="card !mb-0 block p-4 transition-shadow hover:shadow-inset focus-visible:outline focus-visible:outline-2 focus-visible:outline-acc">{inner}</Link>
    : <div className="card !mb-0 p-4">{inner}</div>;
}

const Card = ({ title, action, children }: { title: string; action?: { to: string; label: string }; children: React.ReactNode }) => (
  <section className="card"><div className="mb-3 flex items-center justify-between gap-3"><h2 className="m-0 text-sm font-semibold">{title}</h2>{action && <Link to={action.to} className="text-xs text-accd">{action.label}</Link>}</div>{children}</section>
);

export default function StaffOverview() {
  const { profile } = useAuth();
  const admin = profile?.role === 'admin';
  const { data, error } = useAsync(() => load(admin), [admin]);
  const schoolName = (id: string | null | undefined) => data?.schools.rows.find((s) => s.id === id)?.name;
  const share = data ? activeShare(data.counts.active, data.counts.inactive) : 0;

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Welcome, {profile?.display_name}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{admin ? 'Platform overview' : data?.schools.rows[0]?.name ?? 'Your school'}</p>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data && (
        <>
          <div className="mb-3.5 grid grid-cols-4 gap-3 max-lg:grid-cols-3 max-md:grid-cols-2">
            {admin && <Stat value={data.counts.schools} label="Schools" to="/schools" />}
            <Stat value={data.counts.tutors} label="Tutors" to="/accounts?role=tutor" />
            <Stat value={data.counts.learners} label="Learners" to="/accounts?role=learner" />
            {admin && <Stat value={data.counts.parents} label="Parents" to="/accounts?role=family" />}
            <Stat value={data.counts.classes} label="Classes" to="/classes" />
            <Stat value={data.counts.projects} label="Projects saved" />
            <Stat value={data.counts.active} label="Active accounts" to="/accounts?status=active" />
            <Stat value={data.counts.inactive} label="Inactive accounts" to="/accounts?status=inactive" />
          </div>
          <ParentRequests />
          <div className="grid grid-cols-[1fr_300px] gap-4 max-lg:grid-cols-1">
            <div>
              <Card title="Learner enrollment growth">
                {data.counts.learners === 0 ? <div className="text-mute">No learners registered yet.</div> : <GrowthChart points={data.extras.growth} />}
                {data.extras.truncated && <div className="mt-1 text-xs text-mute">Showing the first {10000} learners.</div>}
              </Card>
              <Card title="Active and inactive accounts">
                {data.counts.active + data.counts.inactive === 0 ? <div className="text-mute">No accounts yet.</div> : (
                  <>
                    <div role="img" aria-label={`${data.counts.active} active and ${data.counts.inactive} inactive accounts`} className="flex h-3 overflow-hidden rounded-full shadow-inset"><div className="bg-ok" style={{ width: `${share}%` }} /></div>
                    <div className="mt-2 text-[13px] text-mute">{data.counts.active} active · {data.counts.inactive} inactive · {share}% active</div>
                  </>
                )}
              </Card>
              <Card title="Recently registered learners" action={{ to: '/accounts?role=learner', label: 'View all' }}>
                {data.extras.learners.length === 0 && <div className="text-mute">No learners yet.</div>}
                {data.extras.learners.map((l) => {
                  const sp = first(l.student_profiles);
                  const where = [l.username, schoolName(sp?.school_id), sp?.grade_level ? `Grade ${sp.grade_level}` : null].filter(Boolean).join(' · ');
                  return <div key={l.id} className="row-item"><span className="chip">{l.display_name.slice(0, 2)}</span><div className="min-w-0 flex-1"><b>{l.display_name}</b><small className="block text-xs text-mute">{where}</small></div><span className="text-xs text-mute">{formatDay(l.created_at)}</span></div>;
                })}
              </Card>
              {admin && (
                <Card title={data.schools.dated ? 'Recently created schools' : 'Schools'} action={{ to: '/schools', label: 'Manage' }}>
                  {data.schools.rows.length === 0 && <div className="text-mute">No schools yet. Add your first one under Schools.</div>}
                  {data.schools.rows.slice(0, 6).map((s) => (
                    <div key={s.id} className="row-item"><span className="chip">{s.name.slice(0, 2)}</span><div className="min-w-0 flex-1"><b>{s.name}</b><small className="block text-xs text-mute">{data.learnersBySchool.filter((x) => x.school_id === s.id).length} learner(s)</small></div>{s.created_at && <span className="text-xs text-mute">{formatDay(s.created_at)}</span>}</div>
                  ))}
                  {!data.schools.dated && data.schools.rows.length > 0 && <div className="mt-1 text-xs text-mute">The date each school was created is not recorded yet.</div>}
                </Card>
              )}
            </div>
            <div>
              <section className="card h-fit"><h2 className="mb-3 mt-0 text-sm font-semibold">Quick actions</h2>
                <div className="flex flex-col gap-2">
                  <Link className="btn btn-primary text-center" to="/accounts" state={{ role: 'learner' }}>Add learners</Link>
                  <Link className="btn text-center" to="/accounts" state={{ role: 'tutor' }}>Add a tutor</Link>
                  {admin && <Link className="btn text-center" to="/schools">Manage schools</Link>}
                  <Link className="btn text-center" to="/classes">View classes</Link>
                  <Link className="btn text-center" to="/reports">Reports</Link>
                </div>
              </section>
              <Card title="Recent submissions">
                {data.extras.submissions.length === 0 && <div className="text-mute">No assignments handed in yet.</div>}
                {data.extras.submissions.map((s) => <div key={s.id} className="py-1.5 text-[13px]"><b>{first(s.profiles)?.display_name ?? 'A learner'}</b> handed in {s.title ? <>"{s.title}"</> : 'an assignment'}<small className="block text-xs text-mute">{formatWhen(s.submitted_at)}</small></div>)}
              </Card>
              <Card title="Recent activity">
                {data.extras.activity.length === 0 && <div className="text-mute">Nothing yet.</div>}
                {data.extras.activity.map((a) => <div key={a.id} className="py-1.5 text-[13px]">{a.text}<small className="block text-xs text-mute">{formatWhen(a.when)}</small></div>)}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
