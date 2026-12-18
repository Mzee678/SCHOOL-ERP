import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { prettyCode } from '../../lib/classCode';
import { supabase } from '../../lib/supabase';
import LiveCourses from './LiveCourses';
import ParentRequests from './ParentRequests';
import type { Msg } from './types';

interface Row { id: string; name: string; grade_level: number | null; status: string; class_codes: { code: string; is_active: boolean }[]; class_memberships: { student_id: string }[] }

export default function Classes() {
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [v, reload] = useReload();
  const [name, setName] = useState('');
  const [grade, setGrade] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(async () => {
    const { data: rows, error: e } = await supabase.from('classes')
      .select('id,name,grade_level,status,class_codes(code,is_active),class_memberships(student_id)').eq('tutor_id', uid).order('created_at', { ascending: false });
    if (e) throw new Error(e.message);
    return (rows ?? []) as Row[];
  }, [uid, v]);

  const create = async () => {
    setMsg(null);
    const { error: e } = await supabase.rpc('create_class', { p_name: name, p_grade: grade ? Number(grade) : null, p_tutor: null });
    if (e) return setMsg({ ok: false, text: e.message });
    setName(''); setGrade(''); reload();
  };

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">My classes</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Create a class, share its code, then open it to control what your learners see.</p>
      <LiveCourses />
      <section className="card max-w-[640px]"><h2 className="mb-3 mt-0 text-sm font-semibold">New class</h2>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Class name" className="field !w-auto min-w-40 flex-1 !py-2.5" placeholder="Class name, like Grade 6 Python" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <select aria-label="Grade" className="field !w-auto !py-2.5" value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="">Grade</option>{Array.from({ length: 12 }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <button type="button" className="btn btn-primary" onClick={() => void create()}>Create</button>
        </div>
        <Status msg={msg} />
      </section>
      <ParentRequests />
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {!data && !error && <div className="text-mute">Loading...</div>}
      {data?.length === 0 && <div className="card text-mute">No classes yet. Create your first one above.</div>}
      {data?.map((c) => {
        const code = c.class_codes.find((k) => k.is_active)?.code; const n = c.class_memberships.length;
        return (
          <section key={c.id} className="card flex flex-wrap items-center justify-between gap-3">
            <div><b>{c.name}</b><div className="text-xs text-mute">{c.grade_level ? `Grade ${c.grade_level} · ` : ''}{n} learner{n === 1 ? '' : 's'}{c.status === 'archived' ? ' · archived' : ''}</div></div>
            <div className="flex items-center gap-2.5">
              {code && <code aria-label="Class code" className="rounded-xl px-2.5 py-1.5 text-lg font-semibold tracking-widest shadow-inset">{prettyCode(code)}</code>}
              <Link className="btn btn-primary" to={`/class/${c.id}`}>Open class</Link>
            </div>
          </section>
        );
      })}
    </div>
  );
}
