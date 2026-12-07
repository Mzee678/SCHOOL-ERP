import { useState } from 'react';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { formatWhen } from '../../lib/format';
import { previewFor } from '../../lib/preview';
import { isLate } from '../../lib/quiz';
import { supabase } from '../../lib/supabase';
import { describeLimit } from '../../lib/timer';
import { KIND_LABEL, parseGrade, parseMinutes, type AssignmentKind } from '../../lib/tutor';
import { FRAME_SANDBOX, embedUrlFor } from '../../lib/tools';
import { ALL_TABS, filterFiles } from '../../lib/workspace';
import type { ManagedClass, Msg } from './types';

interface Assignment { id: string; title: string; instructions: string | null; due_at: string | null; kind: AssignmentKind; time_limit_minutes: number | null }
interface Sub { id: string; assignment_id: string; student_id: string; files: Record<string, unknown> | null; submitted_at: string; grade: number | null; file_path: string | null; file_name: string | null; link_url: string | null; profiles: { display_name: string } | null }

export default function ClassAssignments({ cls }: { cls: ManagedClass }) {
  const [v, reload] = useReload();
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [due, setDue] = useState('');
  const [kind, setKind] = useState<AssignmentKind>('project');
  const [minutes, setMinutes] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [grades, setGrades] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data } = useAsync(async () => {
    const a = await supabase.from('assignments').select('id,title,instructions,due_at,kind,time_limit_minutes').eq('class_id', cls.id).order('created_at', { ascending: false });
    if (a.error) throw new Error(a.error.message);
    const list = ((a.data ?? []) as Partial<Assignment>[]).map((x) => ({ kind: 'project', time_limit_minutes: null, ...x })) as Assignment[];
    const s = list.length ? await supabase.from('submissions').select('id,assignment_id,student_id,files,submitted_at,grade,file_path,file_name,link_url,profiles(display_name)').in('assignment_id', list.map((x) => x.id)) : null;
    if (s?.error) throw new Error(s.error.message);
    return { list, subs: ((s?.data ?? []) as unknown as Sub[]) };
  }, [cls.id, v]);

  const create = async () => {
    setMsg(null);
    if (title.trim().length < 2) return setMsg({ ok: false, text: 'Give the assignment a title.' });
    const limit = parseMinutes(minutes, 600);
    if (!limit.ok) return setMsg({ ok: false, text: 'Time limit must be a whole number of minutes from 1 to 600, or empty for no limit.' });
    const { error } = await supabase.from('assignments').insert({ class_id: cls.id, title: title.trim(), instructions, due_at: due ? new Date(due).toISOString() : null, kind, time_limit_minutes: limit.value });
    if (error) return setMsg({ ok: false, text: error.message });
    setTitle(''); setInstructions(''); setDue(''); setMinutes(''); setKind('project'); reload();
  };
  const remove = async (id: string) => {
    if (!window.confirm('Delete this assignment and all its submissions?')) return;
    const { error } = await supabase.from('assignments').delete().eq('id', id);
    if (error) return setMsg({ ok: false, text: error.message });
    if (openId === id) setOpenId(null);
    reload();
  };
  const saveGrade = async (s: Sub) => {
    setMsg(null);
    const g = parseGrade(grades[s.id] ?? String(s.grade ?? ''));
    if (g === null) return setMsg({ ok: false, text: 'Type a grade from 0 to 100.' });
    const { error } = await supabase.rpc('grade_submission', { p_submission: s.id, p_grade: g, p_comment: comments[s.id] ?? '' });
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: `Saved ${g}/100 for ${s.profiles?.display_name}.` });
    reload();
  };
  const openFile = async (path: string) => {
    const { data: s, error } = await supabase.storage.from('submissions').createSignedUrl(path, 3600);
    if (error || !s) return setMsg({ ok: false, text: error?.message ?? 'Could not open that file.' });
    window.open(s.signedUrl, '_blank', 'noopener');
  };
  const retry = async (a: Assignment, s: Sub) => {
    if (!window.confirm(`Let ${s.profiles?.display_name} start the timer again?`)) return;
    const { error } = await supabase.rpc('allow_retry', { p_kind: 'assignment', p_item: a.id, p_student: s.student_id });
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: 'They can start again.' });
  };

  const subs = data?.subs ?? [];
  const current = data?.list.find((a) => a.id === openId);
  const mine = subs.filter((s) => s.assignment_id === openId);
  const notYet = cls.class_memberships.filter((m) => !mine.some((s) => s.student_id === m.student_id));

  return (
    <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Assignments</h2>
      <label htmlFor="as-title" className="mb-1 block text-xs text-mute">Title</label>
      <input id="as-title" className="field mb-3" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="as-ins" className="mb-1 block text-xs text-mute">Instructions (web links become clickable)</label>
      <textarea id="as-ins" className="field mb-3 h-20" value={instructions} maxLength={5000} onChange={(e) => setInstructions(e.target.value)} />
      <div className="mb-3 grid grid-cols-3 gap-3 max-md:grid-cols-1">
        <div><label htmlFor="as-kind" className="mb-1 block text-xs text-mute">Learners hand in a</label>
          <select id="as-kind" className="field" value={kind} onChange={(e) => setKind(e.target.value as AssignmentKind)}>{(Object.keys(KIND_LABEL) as AssignmentKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></div>
        <div><label htmlFor="as-due" className="mb-1 block text-xs text-mute">Deadline (optional)</label>
          <input id="as-due" type="datetime-local" className="field" value={due} onChange={(e) => setDue(e.target.value)} /></div>
        <div><label htmlFor="as-min" className="mb-1 block text-xs text-mute">Time limit in minutes (optional)</label>
          <input id="as-min" inputMode="numeric" className="field" placeholder="No limit" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></div>
      </div>
      <button type="button" className="btn btn-primary" onClick={() => void create()}>Create assignment</button>
      <Status msg={msg} />
      <div className="mt-2.5">
        {data?.list.length === 0 && <div className="text-mute">No assignments yet.</div>}
        {data?.list.map((a) => (
          <div key={a.id} className="row-item"><div className="min-w-0 flex-1"><b>{a.title}</b>
            {a.time_limit_minutes ? <span className="ml-2 rounded-xl px-2 py-0.5 text-[11px] text-brand-ink shadow-soft">Timed {describeLimit(a.time_limit_minutes)}</span> : null}
            <small className="block text-xs text-mute">{KIND_LABEL[a.kind]} · {a.due_at ? `Due ${formatWhen(a.due_at)}` : 'No deadline'} · {subs.filter((s) => s.assignment_id === a.id).length} of {cls.class_memberships.length} handed in</small></div>
            <button type="button" className="btn" aria-label={`Submissions for ${a.title}`} onClick={() => setOpenId(openId === a.id ? null : a.id)}>Submissions</button>
            <button type="button" className="btn" aria-label={`Delete ${a.title}`} onClick={() => void remove(a.id)}>Delete</button></div>
        ))}
      </div>
      {current && (
        <div className="mt-4"><h3 className="mb-2 text-sm font-semibold">Submissions: {current.title}</h3>
          {mine.length === 0 && <div className="text-mute">Nothing handed in yet.</div>}
          {mine.map((s) => {
            const name = s.profiles?.display_name ?? 'Learner';
            return (
              <div key={s.id} className="row-item flex-wrap">
                <div className="min-w-0 flex-1"><b>{name}</b><small className="block text-xs text-mute">{formatWhen(s.submitted_at)}{isLate(s.submitted_at, current.due_at) ? ' · late' : ''}{s.grade != null ? ` · graded ${s.grade}` : ''}{s.file_name ? ` · ${s.file_name}` : ''}</small></div>
                {current.kind === 'project' && <button type="button" className="btn" aria-label={`Preview ${name}`} onClick={() => setPreviewId(previewId === s.id ? null : s.id)}>Preview</button>}
                {current.kind === 'file' && s.file_path && <button type="button" className="btn" aria-label={`Open file from ${name}`} onClick={() => void openFile(s.file_path!)}>Open file</button>}
                {current.kind === 'link' && s.link_url && <a className="btn" href={s.link_url} target="_blank" rel="noopener noreferrer" aria-label={`Open link from ${name}`}>Open link</a>}
                {current.kind === 'link' && s.link_url && embedUrlFor(s.link_url) && <button type="button" className="btn" aria-label={`Preview link from ${name}`} onClick={() => setPreviewId(previewId === s.id ? null : s.id)}>Preview</button>}
                {current.time_limit_minutes && <button type="button" className="btn" aria-label={`Allow retry for ${name}`} onClick={() => void retry(current, s)}>Allow retry</button>}
                <input type="number" min={0} max={100} aria-label={`Grade for ${name}`} placeholder="/100" className="field !w-20 !py-2" value={grades[s.id] ?? (s.grade ?? '')} onChange={(e) => setGrades((g) => ({ ...g, [s.id]: e.target.value }))} />
                <input aria-label={`Comment for ${name}`} placeholder="Comment" maxLength={500} className="field !w-auto min-w-32 flex-1 !py-2" value={comments[s.id] ?? ''} onChange={(e) => setComments((c) => ({ ...c, [s.id]: e.target.value }))} />
                <button type="button" className="btn btn-primary" aria-label={`Save grade for ${name}`} onClick={() => void saveGrade(s)}>Save</button>
                {previewId === s.id && current.kind === 'link' && s.link_url && embedUrlFor(s.link_url) && <iframe sandbox={FRAME_SANDBOX} referrerPolicy="no-referrer" title={`Linked work by ${name}`} src={embedUrlFor(s.link_url)!} className="mt-2 h-[360px] w-full rounded-2xl border border-line bg-white" />}
                {previewId === s.id && current.kind === 'project' && <iframe sandbox="allow-scripts" title={`Work by ${name}`} className="mt-2 h-[220px] w-full rounded-2xl border border-line bg-white"
                  srcDoc={previewFor(filterFiles(s.files, ALL_TABS), cls.workspace_tabs, cls.workspace_html)} />}
              </div>
            );
          })}
          {notYet.length > 0 && <div className="mt-2 text-xs text-mute">Not handed in: {notYet.map((m) => m.profiles?.display_name).join(', ')}</div>}
        </div>
      )}
    </section>
  );
}
