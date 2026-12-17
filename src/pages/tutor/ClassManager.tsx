import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { prettyCode } from '../../lib/classCode';
import { formatWhen } from '../../lib/format';
import { previewFor } from '../../lib/preview';
import { supabase } from '../../lib/supabase';
import { ALL_TABS, filterFiles } from '../../lib/workspace';
import ClassAssignments from './ClassAssignments';
import ClassAttendance from './ClassAttendance';
import ClassLessons from './ClassLessons';
import ClassNotes from './ClassNotes';
import ClassQuizzes from './ClassQuizzes';
import ClassSettings from './ClassSettings';
import type { ManagedClass, Msg } from './types';

interface LearnerProject { id: string; name: string; files: Record<string, unknown> | null; updated_at: string; profiles: { display_name: string } | null }

export default function ClassManager() {
  const { id = '' } = useParams();
  const [v, reload] = useReload();
  const [msg, setMsg] = useState<Msg | null>(null);
  const [courseId, setCourseId] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(null);
  const cls = useAsync(async () => {
    const { data, error } = await supabase.from('classes')
      .select('id,name,grade_level,workspace_tabs,workspace_html,announcement,tools,class_codes(code,is_active),class_memberships(student_id,profiles(display_name,username)),class_courses(course_id)')
      .eq('id', id).single();
    if (error) throw new Error(error.message);
    return data as unknown as ManagedClass;
  }, [id, v]);
  const extra = useAsync(async () => {
    const [c, p] = await Promise.all([
      supabase.from('courses').select('id,title').order('title'),
      supabase.from('coding_projects').select('id,name,files,updated_at,profiles(display_name)').eq('class_id', id).order('updated_at', { ascending: false }),
    ]);
    const failed = [c, p].find((r) => r.error);
    if (failed?.error) throw new Error(failed.error.message);
    return { courses: (c.data ?? []) as { id: string; title: string }[], projects: (p.data ?? []) as unknown as LearnerProject[] };
  }, [id, v]);

  const k = cls.data;
  if (!k) return cls.error ? <div role="alert" className="text-[13px] text-err">{cls.error}</div> : <div className="text-mute">Loading...</div>;
  const code = k.class_codes.find((c) => c.is_active)?.code;
  const assigned = new Set(k.class_courses.map((c) => c.course_id));
  const courses = extra.data?.courses ?? [];

  const newCode = async () => {
    const { error } = await supabase.rpc('rotate_class_code', { p_class: id });
    if (error) return setMsg({ ok: false, text: error.message });
    reload();
  };
  const assign = async () => {
    if (!courseId) return;
    const { error } = await supabase.from('class_courses').insert({ class_id: id, course_id: courseId });
    if (error) return setMsg({ ok: false, text: error.message });
    setCourseId(''); reload();
  };
  const removeLearner = async (studentId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from the class?`)) return;
    const { error } = await supabase.from('class_memberships').delete().eq('class_id', id).eq('student_id', studentId);
    if (error) return setMsg({ ok: false, text: error.message });
    reload();
  };

  return (
    <div>
      <div className="mb-2"><Link className="btn" to="/">&larr; All classes</Link></div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="m-0 text-xl font-semibold">{k.name}</h1>
          <p className="mb-4 mt-1 text-xs text-mute">{k.class_memberships.length} learner(s). Learners who join with the code land on this class.</p></div>
        <div className="flex items-center gap-2.5">
          {code && <code aria-label="Class code" className="rounded-xl px-2.5 py-1.5 text-lg font-semibold tracking-widest shadow-inset">{prettyCode(code)}</code>}
          <button type="button" className="btn" onClick={() => void newCode()}>New code</button>
        </div>
      </div>
      <Status msg={msg} />
      <div className="grid grid-cols-[1fr_340px] gap-4 max-lg:grid-cols-1">
        <div>
          <ClassSettings key={k.id} cls={k} onSaved={reload} />
          <ClassLessons classId={k.id} classTitle={k.name} />
          <ClassNotes classId={k.id} />
          <ClassAssignments cls={k} />
          <ClassQuizzes classId={k.id} />
        </div>
        <div>
          <ClassAttendance cls={k} />
          <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Courses</h2>
            <div className="flex gap-2">
              <select aria-label="Course to assign" className="field !py-2.5" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
                <option value="">Add a course...</option>{courses.filter((c) => !assigned.has(c.id)).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <button type="button" className="btn" onClick={() => void assign()}>Assign</button>
            </div>
            <div className="mt-2">{courses.filter((c) => assigned.has(c.id)).map((c) => <span key={c.id} className="mb-1.5 mr-1.5 inline-block rounded-xl px-3 py-1.5 text-xs shadow-soft">{c.title}</span>)}</div>
          </section>
          <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Learners</h2>
            {k.class_memberships.length === 0 && <div className="text-mute">Nobody has joined yet. Share the code above.</div>}
            {k.class_memberships.map((m) => (
              <div key={m.student_id} className="row-item"><div className="min-w-0 flex-1"><b>{m.profiles?.display_name}</b><small className="block text-xs text-mute">{m.profiles?.username}</small></div>
                <button type="button" className="btn" aria-label={`Remove ${m.profiles?.display_name}`} onClick={() => void removeLearner(m.student_id, m.profiles?.display_name ?? 'this learner')}>Remove</button></div>
            ))}
          </section>
          <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Learner projects</h2>
            {(extra.data?.projects.length ?? 0) === 0 && <div className="text-mute">No projects saved in this class yet.</div>}
            {extra.data?.projects.map((p) => (
              <div key={p.id} className="row-item flex-wrap"><div className="min-w-0 flex-1"><b>{p.name}</b><small className="block text-xs text-mute">{p.profiles?.display_name} · {formatWhen(p.updated_at)}</small></div>
                <button type="button" className="btn" aria-label={`Preview ${p.name}`} onClick={() => setPreviewId(previewId === p.id ? null : p.id)}>Preview</button>
                {previewId === p.id && <iframe sandbox="allow-scripts" title={`Preview of ${p.name}`} className="mt-2 h-[200px] w-full rounded-2xl border border-line bg-white"
                  srcDoc={previewFor(filterFiles(p.files, ALL_TABS), k.workspace_tabs, k.workspace_html)} />}</div>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
