import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { useAsync } from '../../hooks/useAsync';
import { previewFor } from '../../lib/preview';
import { supabase } from '../../lib/supabase';
import { ALL_TABS, TAB_LABEL, blankFor, filterFiles, starterFor, type CodeFiles, type Tab } from '../../lib/workspace';

interface ClassSettings { id: string; name: string; workspace_tabs: Tab[]; workspace_html: string }
interface ProjectRow { id: string; name: string; updated_at: string }
interface Line { text: string; error: boolean }

const PREVIEW_DELAY = 500;
const SAVE_DELAY = 1200;

async function loadClass(classId: string | undefined): Promise<ClassSettings | null> {
  if (!classId) return null;
  const { data, error } = await supabase.from('classes').select('id,name,workspace_tabs,workspace_html').eq('id', classId).single();
  if (error) throw new Error(error.message);
  return data as ClassSettings;
}

export default function Workspace() {
  const { id: classId } = useParams();
  const { profile } = useAuth();
  const { data: cls, error, loading } = useAsync(() => loadClass(classId), [classId]);
  if (error) return <div role="alert" className="text-[13px] text-err">{error}</div>;
  if (loading) return <div className="text-mute">Loading...</div>;
  return <Editor key={classId ?? 'free'} uid={profile?.id ?? ''} classId={classId} cls={cls} />;
}

function Editor({ uid, classId, cls }: { uid: string; classId: string | undefined; cls: ClassSettings | null }) {
  const tabs: Tab[] = cls?.workspace_tabs ?? ALL_TABS;
  const [tab, setTab] = useState<Tab>(tabs[0]);
  const [name, setName] = useState(cls ? '' : 'My first project');
  const [files, setFiles] = useState<CodeFiles>(() => starterFor(tabs));
  const [projectId, setProjectId] = useState<string | null>(null);
  const [doc, setDoc] = useState(() => previewFor(starterFor(tabs), tabs, cls?.workspace_html));
  const [lines, setLines] = useState<Line[]>([]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const frame = useRef<HTMLIFrameElement>(null);
  const dirty = useRef(false);

  // live preview, a moment after typing stops
  useEffect(() => {
    const t = setTimeout(() => { setLines([]); setDoc(previewFor(files, tabs, cls?.workspace_html)); }, PREVIEW_DELAY);
    return () => clearTimeout(t);
  }, [files, tabs, cls]);

  // console output coming from the sandboxed preview
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      const d = e.data as { k?: unknown; m?: unknown } | null;
      if (!d || typeof d !== 'object' || typeof d.k !== 'string') return;
      setLines((l) => [...l, { text: String(d.m), error: d.k === 'error' }]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const refreshProjects = useCallback(async () => {
    let q = supabase.from('coding_projects').select('id,name,updated_at').eq('owner_id', uid).order('updated_at', { ascending: false });
    q = classId ? q.eq('class_id', classId) : q.is('class_id', null);
    const { data, error } = await q;
    if (error) setStatus({ ok: false, text: error.message }); else setProjects((data ?? []) as ProjectRow[]);
  }, [uid, classId]);
  useEffect(() => { void refreshProjects(); }, [refreshProjects]);

  const save = useCallback(async (auto: boolean) => {
    const clean = filterFiles(files, tabs);
    const title = name.trim() || 'Untitled project';
    const fail = (text: string) => setStatus({ ok: false, text });
    if (projectId) {
      const { error } = await supabase.from('coding_projects').update({ name: title, files: clean, updated_at: new Date().toISOString() }).eq('id', projectId);
      if (error) return fail(error.message);
      if (!auto) await supabase.from('project_versions').insert({ project_id: projectId, files: clean });
    } else {
      const { data, error } = await supabase.from('coding_projects').insert({ owner_id: uid, name: title, files: clean, class_id: classId ?? null }).select('id').single();
      if (error) return fail(error.message);
      setProjectId((data as { id: string }).id);
    }
    dirty.current = false;
    setStatus({ ok: true, text: `${auto ? 'Autosaved' : 'Saved'} ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` });
    void refreshProjects();
  }, [files, tabs, name, projectId, uid, classId, refreshProjects]);

  // autosave only after the first manual save, and only when the learner changed something
  useEffect(() => {
    if (!projectId || !dirty.current) return;
    const t = setTimeout(() => { void save(true); }, SAVE_DELAY);
    return () => clearTimeout(t);
  }, [files, name, projectId, save]);

  const edit = (value: string) => { dirty.current = true; setFiles((f) => ({ ...f, [tab]: value })); };
  const run = () => { setLines([]); setDoc(previewFor(files, tabs, cls?.workspace_html)); };
  const reset = () => { dirty.current = true; setFiles(starterFor(tabs)); };
  const fresh = () => { dirty.current = false; setProjectId(null); setName(''); setFiles(blankFor(tabs)); setTab(tabs[0]); };

  const open = async (id: string) => {
    const { data, error } = await supabase.from('coding_projects').select('id,name,files').eq('id', id).single();
    if (error) return setStatus({ ok: false, text: error.message });
    const row = data as { id: string; name: string; files: Record<string, unknown> };
    dirty.current = false; setProjectId(row.id); setName(row.name); setFiles(filterFiles(row.files, tabs)); setTab(tabs[0]);
  };
  const remove = async (id: string) => {
    if (!window.confirm('Delete this project?')) return;
    const { error } = await supabase.from('coding_projects').delete().eq('id', id);
    if (error) return setStatus({ ok: false, text: error.message });
    if (id === projectId) setProjectId(null);
    void refreshProjects();
  };

  return (
    <div>
      {cls && <div className="mb-2"><Link className="btn" to={`/class/${classId}`}>&larr; Back to {cls.name}</Link></div>}
      <h1 className="m-0 text-xl font-semibold">Coding space</h1>
      <p className="mb-4 mt-1 text-xs text-mute">
        {cls ? `${cls.name} · you can write ${tabs.map((t) => TAB_LABEL[t]).join(', ')}` : 'Your own free space'}. Your work saves automatically once you have saved it once.
      </p>
      <div className="card">
        <div className="mb-2.5 flex flex-wrap gap-2">
          <input aria-label="Project name" className="field !w-auto min-w-36 flex-1 !py-2.5" value={name} placeholder="Project name" maxLength={80}
            onChange={(e) => { dirty.current = true; setName(e.target.value); }} />
          <button type="button" className="btn btn-primary" onClick={run}>Run</button>
          <button type="button" className="btn" onClick={() => void save(false)}>Save</button>
          <button type="button" className="btn" onClick={reset}>Reset</button>
          <button type="button" className="btn" onClick={fresh}>New project</button>
        </div>
        <div className="grid grid-cols-2 gap-3 max-md:grid-cols-1">
          <div>
            <div role="tablist" className="mb-2 flex gap-1">
              {tabs.map((t) => (
                <button key={t} role="tab" aria-selected={t === tab} type="button" onClick={() => setTab(t)}
                  className={`btn ${t === tab ? '!bg-navy !text-white !shadow-inset' : ''}`}>{TAB_LABEL[t]}</button>
              ))}
            </div>
            <textarea aria-label="Code editor" spellCheck={false} value={files[tab] ?? ''} onChange={(e) => edit(e.target.value)}
              className="h-[300px] w-full resize-y rounded-2xl border border-line bg-[#1d1d24] p-3 font-mono text-[13px] leading-normal text-[#e8e8f2]" />
          </div>
          <div>
            <div className="mb-2 flex gap-1"><span className="btn !cursor-default">Live preview</span></div>
            <iframe ref={frame} title="Preview" sandbox="allow-scripts" srcDoc={doc} className="h-[300px] w-full rounded-2xl border border-line bg-white" />
          </div>
        </div>
        <div aria-live="polite" className="mt-2 h-[90px] overflow-auto whitespace-pre-wrap rounded-2xl bg-[#1d1d24] px-3 py-2.5 font-mono text-xs leading-normal text-[#cfcfe0]">
          {lines.length === 0 ? 'Console output appears here.' : lines.map((l, i) => <div key={i} className={l.error ? 'text-[#ff8d8d]' : ''}>{l.text}</div>)}
        </div>
        <div role="status" className={`mt-2 min-h-5 text-[13px] ${status?.ok ? 'text-ok' : 'text-err'}`}>{status?.text}</div>
      </div>
      <section className="card">
        <h2 className="mb-3 mt-0 text-sm font-semibold">My projects</h2>
        {projects.length === 0 && <div className="text-mute">No saved projects yet. Write some code and select Save.</div>}
        {projects.map((p) => (
          <div key={p.id} className="row-item">
            <div className="min-w-0 flex-1"><b>{p.name}</b><small className="block text-xs text-mute">Saved {new Date(p.updated_at).toLocaleString('en-GB')}</small></div>
            <button type="button" className="btn" onClick={() => void open(p.id)}>Open</button>
            <button type="button" className="btn" onClick={() => void remove(p.id)}>Delete</button>
          </div>
        ))}
      </section>
    </div>
  );
}
