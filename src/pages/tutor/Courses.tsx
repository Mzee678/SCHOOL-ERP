import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { supabase } from '../../lib/supabase';
import type { Msg } from './types';

interface Lesson { id: string; position: number; title: string; body: string | null }
interface Course { id: string; title: string; language: string; lessons: Lesson[] }
const LANGUAGES = [['html', 'HTML'], ['css', 'CSS'], ['javascript', 'JavaScript'], ['java', 'Java'], ['python', 'Python'], ['scratch', 'Scratch'], ['arduino', 'Arduino']] as const;

export default function Courses() {
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [v, reload] = useReload();
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('html');
  const [description, setDescription] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(async () => {
    const { data: rows, error: e } = await supabase.from('courses').select('id,title,language,lessons(id,position,title,body)').eq('created_by', uid).order('title');
    if (e) throw new Error(e.message);
    return ((rows ?? []) as Course[]).map((c) => ({ ...c, lessons: [...c.lessons].sort((a, b) => a.position - b.position) }));
  }, [uid, v]);

  const create = async () => {
    setMsg(null);
    if (title.trim().length < 2) return setMsg({ ok: false, text: 'Give the course a title.' });
    const { error: e } = await supabase.from('courses').insert({ created_by: uid, title: title.trim(), language, description: description.trim() || null });
    if (e) return setMsg({ ok: false, text: e.message });
    setTitle(''); setDescription(''); reload();
  };
  const del = async (table: 'courses' | 'lessons', id: string, what: string) => {
    if (!window.confirm(what)) return;
    const { error: e } = await supabase.from(table).delete().eq('id', id);
    if (e) return setMsg({ ok: false, text: e.message });
    reload();
  };

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Courses</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Build a course, add lessons, then assign it to a class from the class page.</p>
      <section className="card max-w-[640px]"><h2 className="mb-3 mt-0 text-sm font-semibold">New course</h2>
        <div className="mb-3 flex gap-2">
          <input aria-label="Course title" className="field !py-2.5" placeholder="Course title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
          <select aria-label="Language" className="field !w-auto !py-2.5" value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>
        <input aria-label="Description" className="field mb-3 !py-2.5" placeholder="Description (optional)" maxLength={300} value={description} onChange={(e) => setDescription(e.target.value)} />
        <button type="button" className="btn btn-primary" onClick={() => void create()}>Create course</button>
        <Status msg={msg} />
      </section>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {data?.length === 0 && <div className="card text-mute">No courses of your own yet.</div>}
      {data?.map((c) => (
        <section key={c.id} className="card">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><b>{c.title}</b><div className="text-xs text-mute">{c.language} · {c.lessons.length} lesson(s)</div></div>
            <div className="flex gap-2"><button type="button" className="btn" aria-label={`Lessons of ${c.title}`} onClick={() => setOpen(open === c.id ? null : c.id)}>Lessons</button>
              <button type="button" className="btn" aria-label={`Delete ${c.title}`} onClick={() => void del('courses', c.id, 'Delete this course and its lessons?')}>Delete</button></div></div>
          {open === c.id && (
            <div className="mt-3">
              {c.lessons.map((l) => (
                <div key={l.id} className="row-item"><span className="chip">{l.position}</span><div className="min-w-0 flex-1"><b>{l.title}</b><small className="block text-xs text-mute">{(l.body ?? '').slice(0, 80)}</small></div>
                  <button type="button" className="btn" aria-label={`Delete lesson ${l.title}`} onClick={() => void del('lessons', l.id, 'Delete this lesson?')}>Delete</button></div>
              ))}
              <LessonForm course={c} onAdded={reload} />
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function LessonForm({ course, onAdded }: { course: Course; onAdded: () => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [msg, setMsg] = useState<Msg | null>(null);
  const add = async () => {
    if (!title.trim()) return setMsg({ ok: false, text: 'Give the lesson a title.' });
    const position = (course.lessons[course.lessons.length - 1]?.position ?? 0) + 1;
    const { error } = await supabase.from('lessons').insert({ course_id: course.id, position, title: title.trim(), body });
    if (error) return setMsg({ ok: false, text: error.message });
    setTitle(''); setBody(''); setMsg(null); onAdded();
  };
  return (
    <div className="mt-3">
      <label htmlFor={`lt-${course.id}`} className="mb-1 block text-xs text-mute">New lesson title</label>
      <input id={`lt-${course.id}`} className="field mb-3" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor={`lb-${course.id}`} className="mb-1 block text-xs text-mute">Lesson content</label>
      <textarea id={`lb-${course.id}`} className="field mb-3 h-[110px]" maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
      <button type="button" className="btn btn-primary" onClick={() => void add()}>Add lesson</button>
      <Status msg={msg} />
    </div>
  );
}
