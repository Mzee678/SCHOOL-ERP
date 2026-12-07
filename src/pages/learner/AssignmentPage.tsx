import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import Countdown from '../../components/Countdown';
import Linkified from '../../components/Linkified';
import { useAsync } from '../../hooks/useAsync';
import { useCountdown } from '../../hooks/useCountdown';
import { useTimedSession } from '../../hooks/useTimedSession';
import { isHttpsUrl } from '../../lib/links';
import { isLate } from '../../lib/quiz';
import { supabase } from '../../lib/supabase';
import { describeLimit, formatDueIn } from '../../lib/timer';
import { checkSubmissionFile, submissionPath, type AssignmentKind } from '../../lib/tutor';

interface Assignment { id: string; title: string; instructions: string | null; due_at: string | null; class_id: string; kind: AssignmentKind; time_limit_minutes: number | null }
interface Submission { id: string; project_id: string | null; submitted_at: string; grade: number | null; file_name: string | null; link_url: string | null }
interface ProjectLite { id: string; name: string; class_id: string | null }
interface View { assignment: Assignment; submission: Submission | null; projects: ProjectLite[]; feedback: { body: string }[]; sessions: { submitted_at: string | null }[] }

const when = (d: string) => new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

async function load(aid: string, uid: string): Promise<View> {
  const [a, s, p, ss] = await Promise.all([
    supabase.from('assignments').select('id,title,instructions,due_at,class_id,kind,time_limit_minutes').eq('id', aid).single(),
    supabase.from('submissions').select('id,project_id,submitted_at,grade,file_name,link_url').eq('assignment_id', aid).eq('student_id', uid).maybeSingle(),
    supabase.from('coding_projects').select('id,name,class_id').eq('owner_id', uid).order('updated_at', { ascending: false }),
    supabase.from('timed_sessions').select('id,submitted_at').eq('kind', 'assignment').eq('item_id', aid).eq('student_id', uid),
  ]);
  const failed = [a, s, p, ss].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const raw = a.data as Omit<Assignment, 'kind' | 'time_limit_minutes'> & Partial<Pick<Assignment, 'kind' | 'time_limit_minutes'>>;
  const assignment: Assignment = { ...raw, kind: raw.kind ?? 'project', time_limit_minutes: raw.time_limit_minutes ?? null };
  const submission = (s.data as Submission | null) ?? null;
  const all = (p.data ?? []) as ProjectLite[];
  const projects = [...all.filter((x) => x.class_id === assignment.class_id), ...all.filter((x) => x.class_id !== assignment.class_id)];
  const fb = submission ? await supabase.from('feedback').select('body,created_at').eq('submission_id', submission.id).order('created_at') : null;
  return { assignment, submission, projects, feedback: (fb?.data ?? []) as { body: string }[], sessions: (ss.data ?? []) as { submitted_at: string | null }[] };
}

export default function AssignmentPage() {
  const { id: classId = '', aid = '' } = useParams();
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [version, setVersion] = useState(0);
  const { data, error } = useAsync(() => load(aid, uid), [aid, uid, version]);
  if (!data) return error ? <div role="alert" className="text-[13px] text-err">{error}</div> : <div className="text-mute">Loading...</div>;
  return <Body key={`${aid}-${version}`} classId={classId} uid={uid} data={data} reload={() => setVersion((v) => v + 1)} />;
}

function Body({ classId, uid, data, reload }: { classId: string; uid: string; data: View; reload: () => void }) {
  const { assignment: A, submission: S, projects, feedback, sessions } = data;
  const timed = A.time_limit_minutes !== null;
  const session = useTimedSession('assignment', A.id, timed && sessions.some((x) => !x.submitted_at));
  // a clock started during this visit counts too, otherwise the Start button would come back when time runs out
  const hadSession = sessions.length > 0 || session.state !== 'idle';
  const left = useCountdown(session.state === 'running' ? session.deadline : null, session.finish);
  const [chosen, setChosen] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const graded = S?.grade != null;
  const projectId = chosen || projects[0]?.id || '';
  const timeUp = timed && hadSession && session.state !== 'running';
  const mustStart = timed && !hadSession && session.state !== 'running';
  const canHandIn = !graded && !timeUp && !mustStart && !(timed && S && hadSession && session.state !== 'running');

  const save = async (fields: Record<string, unknown>) => {
    const res = S
      ? await supabase.from('submissions').update({ ...fields, submitted_at: new Date().toISOString() }).eq('id', S.id)
      : await supabase.from('submissions').insert({ assignment_id: A.id, student_id: uid, ...fields });
    setBusy(false);
    if (res.error) return setProblem(res.error.message);
    reload();
  };

  const handInProject = async () => {
    setBusy(true); setProblem('');
    const { data: p, error } = await supabase.from('coding_projects').select('files').eq('id', projectId).single();
    if (error || !p) { setBusy(false); return setProblem(error?.message ?? 'Could not read that project.'); }
    await save({ project_id: projectId, files: (p as { files: unknown }).files });
  };
  const handInFile = async (file: File | undefined) => {
    setProblem('');
    if (!file) return setProblem('Choose a file first.');
    const bad = checkSubmissionFile(file);
    if (bad) return setProblem(bad);
    setBusy(true);
    const path = submissionPath(A.class_id, A.id, uid, file.name, crypto.randomUUID());
    const up = await supabase.storage.from('submissions').upload(path, file, { contentType: file.type || undefined });
    if (up.error) { setBusy(false); return setProblem(up.error.message); }
    await save({ files: {}, file_path: path, file_name: file.name, link_url: null, project_id: null });
  };
  const handInLink = async () => {
    setProblem('');
    if (!isHttpsUrl(link)) return setProblem('Paste a link that starts with https://');
    setBusy(true);
    await save({ files: {}, link_url: link.trim(), file_path: null, file_name: null, project_id: null });
  };

  return (
    <div>
      <div className="mb-2"><Link className="btn" to={`/class/${classId}`}>&larr; Back to class</Link></div>
      <h1 className="m-0 text-xl font-semibold">{A.title}{timed && <span className="ml-2 rounded-xl px-2.5 py-1 align-middle text-xs font-medium text-brand-ink shadow-soft">Timed</span>}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{A.due_at ? `Due ${when(A.due_at)} · ${formatDueIn(Date.parse(A.due_at) - Date.now())}` : 'No deadline'}</p>
      <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Instructions</h2><div className="whitespace-pre-wrap">{A.instructions ? <Linkified text={A.instructions} /> : 'No extra instructions.'}</div></section>

      {S && (
        <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Your work</h2>
          <div>Handed in {when(S.submitted_at)}{isLate(S.submitted_at, A.due_at) ? ' (late)' : ''}{S.file_name ? ` · ${S.file_name}` : ''}</div>
          {S.link_url && <div className="mt-1 text-xs"><Linkified text={S.link_url} /></div>}
          {graded ? <div className="mt-2"><span className="rounded-xl bg-panel px-3 py-1.5 text-xs shadow-soft">Grade {S.grade} / 100</span></div>
            : <div className="mt-1.5 text-mute">Waiting for your tutor to grade it.</div>}
          {feedback.map((f, i) => <div key={i} className="row-item whitespace-pre-wrap">{f.body}</div>)}
        </section>
      )}

      {mustStart && !graded && (
        <section className="card max-w-[560px]"><h2 className="mb-2 mt-0 text-sm font-semibold">This work is timed</h2>
          <p className="mb-3 mt-0 text-[13px]">You will have <b>{describeLimit(A.time_limit_minutes!)}</b> from the moment you press Start. The clock cannot be paused, and you can only start once.</p>
          <button type="button" className="btn btn-primary" onClick={() => void session.start()}>Start timed work</button>
          {session.error && <div role="alert" className="mt-2 text-[13px] text-err">{session.error}</div>}
        </section>
      )}
      {session.state === 'running' && left !== null && <div className="sticky top-2 z-10 mb-3"><Countdown ms={left} label="Time left" /></div>}
      {timeUp && !graded && !S && <div role="status" className="card text-[13px]">Your time for this work has ended. Ask your tutor if you need another go.</div>}

      {canHandIn && (
        <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">{S ? 'Hand in again' : 'Hand in'}</h2>
          {A.kind === 'project' && (projects.length > 0 ? (
            <>
              <div className="flex flex-wrap gap-2">
                <select aria-label="Project" className="field !w-auto min-w-40 flex-1 !py-2.5" value={projectId} onChange={(e) => setChosen(e.target.value)}>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handInProject()}>{S ? 'Resubmit' : 'Submit'}</button>
              </div>
              <div className="mt-2 text-xs text-mute">Your project is copied as it is right now. Change it later and hand in again until it is graded.</div>
            </>
          ) : <div className="text-mute">Save a project in the coding space first, then come back to hand it in.</div>)}
          {A.kind === 'file' && <FileForm busy={busy} again={!!S} onSubmit={(f) => void handInFile(f)} />}
          {A.kind === 'link' && (
            <div className="flex flex-wrap gap-2">
              <input aria-label="Link to hand in" className="field !w-auto min-w-48 flex-1 !py-2.5" placeholder="https://..." value={link} onChange={(e) => setLink(e.target.value)} />
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void handInLink()}>{S ? 'Resubmit' : 'Submit'}</button>
            </div>
          )}
          {A.kind === 'project' && <div className="mt-2.5"><Link className="btn inline-block" to={`/class/${classId}/work`}>Open coding space</Link></div>}
          <div role="alert" className="mt-2 min-h-5 text-[13px] text-err">{problem}</div>
        </section>
      )}
    </div>
  );
}

function FileForm({ busy, again, onSubmit }: { busy: boolean; again: boolean; onSubmit: (f: File | undefined) => void }) {
  const [file, setFile] = useState<File | undefined>();
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="File to hand in" type="file" className="text-xs" accept=".sb3,.sb2,.ino,.java,.zip,.pdf,.png,.jpg,.jpeg,.txt,.doc,.docx,.ppt,.pptx" onChange={(e) => setFile(e.target.files?.[0])} />
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onSubmit(file)}>{again ? 'Resubmit' : 'Submit'}</button>
      </div>
      <div className="mt-2 text-xs text-mute">Scratch (.sb3), Arduino (.ino), Java (.java), zip, PDF, image or Office file, up to 10 MB.</div>
    </div>
  );
}
