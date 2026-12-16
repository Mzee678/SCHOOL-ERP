import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import CodeEditor from '../../components/CodeEditor';
import { useAsync } from '../../hooks/useAsync';
import { previewFor } from '../../lib/preview';
import { supabase } from '../../lib/supabase';
import { ALL_TABS, TAB_LABEL, blankFor, filterFiles, starterFor, type CodeFiles, type Tab } from '../../lib/workspace';

interface ClassSettings { id: string; name: string; workspace_tabs: Tab[]; workspace_html: string }
interface ProjectRow { id: string; name: string; updated_at: string }
interface Line { text: string; error: boolean }

const FILE_NAME: Record<Tab, string> = { html: 'index.html', css: 'style.css', js: 'script.js' };
const DOT: Record<Tab, string> = { html: 'bg-[#e06c4c]', css: 'bg-[#a78bfa]', js: 'bg-[#e5c07b]' };
const PREVIEW_DELAY = 500;
const SAVE_DELAY = 1200;
/** A restore point is kept at most this often per project, so pressing Save again and again cannot fill the database. */
const VERSION_GAP = 10 * 60 * 1000;
const SAVED_FLASH = 2500;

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
  const [flash, setFlash] = useState<'idle' | 'saving' | 'saved'>('idle');
  const frame = useRef<HTMLIFrameElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const dirty = useRef(false);
  const persisted = useRef('');      // what is in the database right now, so an unchanged project is never written again
  const lastVersionAt = useRef(0);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toTop = () => top.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });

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
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  const save = useCallback(async (auto: boolean) => {
    const clean = filterFiles(files, tabs);
    const title = name.trim() || 'Untitled project';
    const snap = JSON.stringify({ title, clean });
    const fail = (text: string) => { setFlash('idle'); setStatus({ ok: false, text }); };
    if (projectId && snap === persisted.current) {
      if (!auto) setStatus({ ok: true, text: 'Already saved. There is nothing new to save.' });
      return;
    }
    if (!auto) { clearTimeout(flashTimer.current); setFlash('saving'); }
    const now = new Date();
    if (projectId) {
      const { error } = await supabase.from('coding_projects').update({ name: title, files: clean, updated_at: now.toISOString() }).eq('id', projectId);
      if (error) return fail(error.message);
      if (!auto && now.getTime() - lastVersionAt.current > VERSION_GAP) {
        lastVersionAt.current = now.getTime();
        await supabase.from('project_versions').insert({ project_id: projectId, files: clean });
      }
    } else {
      const { data, error } = await supabase.from('coding_projects').insert({ owner_id: uid, name: title, files: clean, class_id: classId ?? null }).select('id').single();
      if (error) return fail(error.message);
      setProjectId((data as { id: string }).id);
    }
    persisted.current = snap;
    dirty.current = false;
    const at = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    setStatus({ ok: true, text: auto ? `Autosaved ${at}` : `Saved at ${at}. You can find it in My projects below.` });
    if (auto) setProjects((ps) => ps.map((p) => (p.id === projectId ? { ...p, name: title, updated_at: now.toISOString() } : p)).sort((x, y) => y.updated_at.localeCompare(x.updated_at)));
    else { void refreshProjects(); setFlash('saved'); flashTimer.current = setTimeout(() => setFlash('idle'), SAVED_FLASH); }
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
  /** Work that is not in the database yet must never be thrown away by accident. */
  const keepWork = async (): Promise<boolean> => {
    if (!dirty.current) return true;
    if (projectId) { await save(true); return true; }
    return window.confirm('Your current work is not saved yet. Continue and lose it?');
  };
  const fresh = async () => {
    if (!(await keepWork())) return;
    dirty.current = false; persisted.current = ''; setProjectId(null); setName(''); setFiles(blankFor(tabs)); setTab(tabs[0]);
    setStatus({ ok: true, text: 'New project ready. Give it a name, then select Save.' }); toTop();
  };

  const open = async (id: string) => {
    if (id === projectId) { setStatus({ ok: true, text: 'This project is already open in the editor.' }); toTop(); return; }
    if (!(await keepWork())) return;
    const { data, error } = await supabase.from('coding_projects').select('id,name,files').eq('id', id).single();
    if (error) return setStatus({ ok: false, text: error.message });
    const row = data as { id: string; name: string | null; files: Record<string, unknown> | null };
    const clean = filterFiles(row.files, tabs);
    dirty.current = false; persisted.current = JSON.stringify({ title: (row.name ?? '').trim() || 'Untitled project', clean });
    lastVersionAt.current = 0; setProjectId(row.id); setName(row.name ?? ''); setFiles(clean); setTab(tabs[0]);
    setStatus({ ok: true, text: `Opened ${row.name ?? 'your project'}. Keep coding, it saves by itself.` }); toTop();
  };
  const remove = async (id: string) => {
    if (!window.confirm('Delete this project?')) return;
    const { error } = await supabase.from('coding_projects').delete().eq('id', id);
    if (error) return setStatus({ ok: false, text: error.message });
    if (id === projectId) { setProjectId(null); persisted.current = ''; }
    void refreshProjects();
  };

  return (
    <div ref={top}>
      {cls && <div className="mb-2"><Link className="btn" to={`/class/${classId}`}>&larr; Back to {cls.name}</Link></div>}
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="m-0 text-xl font-semibold">Web space</h1>
          <p className="mb-0 mt-1 text-xs text-mute">{cls ? `${cls.name} · you can write ${tabs.map((t) => TAB_LABEL[t]).join(', ')}` : 'Your own free space'}. Save once and it keeps saving for you.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Project name" className="field !w-48 !py-2" value={name} placeholder="Project name" maxLength={80}
            onChange={(e) => { dirty.current = true; setName(e.target.value); }} />
          <button type="button" className="btn btn-primary !px-5" onClick={run}>&#9654; Run</button>
          <button type="button" className="btn" disabled={flash === 'saving'} onClick={() => void save(false)}>{flash === 'saving' ? 'Saving...' : flash === 'saved' ? 'Saved ✓' : 'Save'}</button>
          <button type="button" className="btn" onClick={reset}>Reset</button>
          <button type="button" className="btn" onClick={() => void fresh()}>New project</button>
        </div>
      </div>
      <div role="status" className={`mb-2 min-h-5 text-[13px] ${status?.ok ? 'text-ok' : 'text-err'}`}>{status?.text}</div>
      <div className="mb-3.5 overflow-hidden rounded-3xl bg-[#1b1d23] shadow-raised">
        <div className="grid grid-cols-2 max-md:grid-cols-1">
          <div className="min-w-0 border-r border-white/10 max-md:border-b max-md:border-r-0">
            <div role="tablist" className="flex items-end gap-1 bg-[#21252b] px-2 pt-2">
              {tabs.map((t) => (
                <button key={t} role="tab" aria-selected={t === tab} type="button" onClick={() => setTab(t)}
                  className={`flex items-center gap-2 rounded-t-xl px-3.5 py-2 text-xs transition-colors ${t === tab ? 'bg-[#282c34] text-white' : 'text-[#9aa3b2] hover:text-white'}`}>
                  <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[t]}`} />{TAB_LABEL[t]}
                </button>
              ))}
              <span className="ml-auto pb-2 pr-2 text-[11px] text-[#6b7383]">{FILE_NAME[tab]}</span>
            </div>
            <CodeEditor value={files[tab] ?? ''} onChange={edit} tab={tab} label="Code editor" />
          </div>
          <div className="min-w-0 bg-white">
            <div className="flex items-center justify-between bg-[#21252b] px-3.5 py-2.5 text-xs text-[#9aa3b2]"><span className="text-white">Live preview</span><span className="text-[11px] text-[#6b7383]">updates as you type</span></div>
            <iframe ref={frame} title="Preview" sandbox="allow-scripts" srcDoc={doc} className="block h-[340px] w-full border-0 bg-white" />
          </div>
        </div>
        <div className="border-t border-white/10 bg-[#16181d]">
          <div className="flex items-center justify-between px-3.5 py-2 text-[11px] text-[#6b7383]"><span>Console</span>
            <button type="button" className="text-[#9aa3b2] hover:text-white" onClick={() => setLines([])}>Clear</button></div>
          <div aria-live="polite" className="h-[96px] overflow-auto whitespace-pre-wrap px-3.5 pb-2.5 font-mono text-xs leading-normal text-[#cfd3dc]">
            {lines.length === 0 ? <span className="text-[#6b7383]">Console output appears here.</span> : lines.map((l, i) => <div key={i} className={l.error ? 'text-[#ff8d8d]' : ''}>{l.text}</div>)}
          </div>
        </div>
      </div>
      <section className="card">
        <h2 className="mb-3 mt-0 text-sm font-semibold">My projects</h2>
        {projects.length === 0 ? <div className="text-mute">No saved projects yet. Write some code and select Save.</div> : <p className="m-0 mb-1 text-xs text-mute">Select Open to continue a project in the editor above.</p>}
        {projects.map((p) => (
          <div key={p.id} className="row-item">
            <div className="min-w-0 flex-1"><b>{p.name}</b>{p.id === projectId && <span className="ml-2 rounded-xl px-2 py-0.5 text-[11px] text-brand-ink shadow-soft">Open now</span>}<small className="block text-xs text-mute">Saved {new Date(p.updated_at).toLocaleString('en-GB')}</small></div>
            <button type="button" className="btn" aria-label={`Open ${p.name}`} onClick={() => void open(p.id)}>Open</button>
            <button type="button" className="btn" onClick={() => void remove(p.id)}>Delete</button>
          </div>
        ))}
      </section>
    </div>
  );
}
