import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAsync } from '../../hooks/useAsync';
import { supabase } from '../../lib/supabase';
import ParentRequests from '../tutor/ParentRequests';

const head = { count: 'exact' as const, head: true };

async function load(admin: boolean) {
  const [sc, tu, le, fa, cl, pj, recent, sch, sp] = await Promise.all([
    admin ? supabase.from('schools').select('*', head) : Promise.resolve({ count: null, error: null }),
    supabase.from('profiles').select('*', head).eq('role', 'tutor'),
    supabase.from('profiles').select('*', head).eq('role', 'learner'),
    admin ? supabase.from('profiles').select('*', head).eq('role', 'family') : Promise.resolve({ count: null, error: null }),
    supabase.from('classes').select('*', head),
    supabase.from('coding_projects').select('*', head),
    supabase.from('profiles').select('display_name,username,role,created_at').order('created_at', { ascending: false }).limit(6),
    supabase.from('schools').select('id,name').order('name'),
    supabase.from('student_profiles').select('school_id'),
  ]);
  const failed = [sc, tu, le, fa, cl, pj, recent, sch, sp].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return {
    counts: { schools: sc.count ?? 0, tutors: tu.count ?? 0, learners: le.count ?? 0, parents: fa.count ?? 0, classes: cl.count ?? 0, projects: pj.count ?? 0 },
    recent: (recent.data ?? []) as { display_name: string; username: string; role: string; created_at: string }[],
    schools: (sch.data ?? []) as { id: string; name: string }[],
    learnersBySchool: (sp.data ?? []) as { school_id: string | null }[],
  };
}

const Stat = ({ value, label }: { value: number; label: string }) => (
  <div className="card !mb-0 p-4"><b className="block text-[22px] font-semibold">{value}</b><span className="text-xs text-mute">{label}</span></div>
);

export default function StaffOverview() {
  const { profile } = useAuth();
  const admin = profile?.role === 'admin';
  const { data, error } = useAsync(() => load(admin), [admin]);
  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Welcome, {profile?.display_name}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{admin ? 'Platform overview' : data?.schools[0]?.name ?? 'Your school'}</p>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data && (
        <>
          <div className="mb-3.5 grid grid-cols-3 gap-3 max-md:grid-cols-2">
            {admin && <Stat value={data.counts.schools} label="Schools" />}
            <Stat value={data.counts.tutors} label="Tutors" />
            <Stat value={data.counts.learners} label="Learners" />
            {admin && <Stat value={data.counts.parents} label="Parents" />}
            <Stat value={data.counts.classes} label="Classes" />
            <Stat value={data.counts.projects} label="Projects saved" />
          </div>
          <ParentRequests />
          <div className="grid grid-cols-[1fr_300px] gap-4 max-lg:grid-cols-1">
            <div>
              {admin && (
                <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Schools</h2>
                  {data.schools.length === 0 && <div className="text-mute">No schools yet. Add your first one under Schools.</div>}
                  {data.schools.map((s) => <div key={s.id} className="row-item"><span className="chip">{s.name.slice(0, 2)}</span><div className="min-w-0 flex-1"><Link to={`/schools/${s.id}`} className="font-semibold hover:text-accd">{s.name}</Link><small className="block text-xs text-mute">{data.learnersBySchool.filter((x) => x.school_id === s.id).length} learner(s)</small></div></div>)}
                </section>
              )}
              <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Newest accounts</h2>
                {data.recent.length === 0 && <div className="text-mute">No accounts yet.</div>}
                {data.recent.map((p) => <div key={p.username} className="row-item"><span className="chip">{p.display_name.slice(0, 2)}</span><div className="min-w-0 flex-1"><b>{p.display_name}</b><small className="block text-xs text-mute">{p.username} · {p.role} · {new Date(p.created_at).toLocaleDateString('en-GB')}</small></div></div>)}
              </section>
            </div>
            <section className="card h-fit"><h2 className="mb-3 mt-0 text-sm font-semibold">Quick actions</h2>
              <div className="flex flex-col gap-2">
                <Link className="btn btn-primary text-center" to="/accounts">Create accounts</Link>
                {admin && <Link className="btn text-center" to="/schools">Manage schools</Link>}
                <Link className="btn text-center" to="/classes">View classes</Link>
                <Link className="btn text-center" to="/reports">Reports</Link>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
