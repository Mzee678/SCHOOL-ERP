import { useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { LANGUAGES, LESSON_TEMPLATES, classCourseMark, guessLanguage, nextLessonTitle, nextPosition, templateBody, type TemplateId } from '../../lib/lessonTemplates';
import { supabase } from '../../lib/supabase';
import type { Msg } from './types';

interface Lesson { id: string; position: number; title: string; body: string | null }
interface OwnCourse { id: string; lessons: Lesson[] }

async function load(uid: string, classId: string) {
  const [own, cc] = await Promise.all([
    supabase.from('courses').select('id,lessons(id,position,title,body)').eq('created_by', uid).eq('description', classCourseMark(classId)),
    supabase.from('class_courses').select('course_id').eq('class_id', classId),
  ]);
  const failed = [own, cc].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const row = ((own.data ?? []) as unknown as OwnCourse[])[0];
  const course = row ? { ...row, lessons: [...row.lessons].sort((a, b) => a.position - b.position) } : null;
  const assigned = !!course && ((cc.data ?? []) as { course_id: string }[]).some((r) => r.course_id === course.id);
  return { course, assigned };
}

/** Numbered lessons for one class, built from templates. Learners see them under My courses. */
export default function ClassLessons({ classId, classTitle }: { classId: string; classTitle: string }) {
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const [v, reload] = useReload();
  const [template, setTemplate] = useState<TemplateId>('blank');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [language, setLanguage] = useState(() => guessLanguage(classTitle));
  const [editing, setEditing] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [reading, setReading] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data, error } = useAsync(() => load(uid, classId), [uid, classId, v]);
  const lessons = data?.course?.lessons ?? [];

  const pickTemplate = (id: TemplateId) => {
    if (body.trim() !== '' && body !== templateBody(template) && !window.confirm('Replace what you have written with this template?')) return;
    setTemplate(id); setBody(templateBody(id));
  };

  const add = async () => {
    setMsg(null);
    const lessonTitle = title.trim() || nextLessonTitle(lessons);
    let courseId = data?.course?.id;
    if (!courseId) {
      const made = await supabase.from('courses').insert({ created_by: uid, title: `${classTitle} lessons`, language, description: classCourseMark(classId) }).select('id').single();
      if (made.error) return setMsg({ ok: false, text: made.error.message });
      courseId = (made.data as { id: string }).id;
    }
    if (!data?.assigned) {
      const { error: e } = await supabase.from('class_courses').insert({ class_id: classId, course_id: courseId });
      if (e) return setMsg({ ok: false, text: e.message });
    }
    const { error: e } = await supabase.from('lessons').insert({ course_id: courseId, position: nextPosition(lessons), title: lessonTitle, body });
    if (e) return setMsg({ ok: false, text: e.message });
    setTitle(''); setBody(''); setTemplate('blank'); setMsg({ ok: true, text: `${lessonTitle} added. Your learners can see it under My courses.` }); reload();
  };

  const startEdit = (l: Lesson) => { setEditing(l.id); setEditTitle(l.title); setEditBody(l.body ?? ''); setMsg(null); };
  const saveEdit = async () => {
    if (!editing) return;
    if (!editTitle.trim()) return setMsg({ ok: false, text: 'Give the lesson a title.' });
    const { data: rows, error: e } = await supabase.from('lessons').update({ title: editTitle.trim(), body: editBody }).eq('id', editing).select('id');
    if (e) return setMsg({ ok: false, text: e.message });
    if (!rows || rows.length === 0) return setMsg({ ok: false, text: 'The lesson was not changed. Your account may not be allowed to edit lessons yet.' });
    setEditing(null); setMsg({ ok: true, text: 'Lesson saved.' }); reload();
  };
  const remove = async (l: Lesson) => {
    if (!window.confirm(`Delete ${l.title}?`)) return;
    const { error: e } = await supabase.from('lessons').delete().eq('id', l.id);
    if (e) return setMsg({ ok: false, text: e.message });
    if (editing === l.id) setEditing(null);
    reload();
  };

  return (
    <section className="card"><h2 className="mb-1 mt-0 text-sm font-semibold">Lessons</h2>
      <p className="m-0 mb-3 text-xs text-mute">Add numbered lessons for this class. Learners read them and tick them off under My courses.</p>
      {error && <div role="alert" className="text-[13px] text-err">{error}</div>}
      {data && lessons.length === 0 && <div className="mb-2 text-mute">No lessons yet. Add Lesson 1 below.</div>}
      {lessons.map((l) => (
        <div key={l.id} className="row-item flex-wrap">
          <span className="chip">{l.position}</span>
          <div className="min-w-[11rem] flex-1"><b>{l.title}</b><small className="block text-xs text-mute">{(l.body ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'No content yet'}</small></div>
          <button type="button" className="btn" aria-expanded={reading === l.id} aria-label={`Preview ${l.title}`} onClick={() => setReading(reading === l.id ? null : l.id)}>{reading === l.id ? 'Hide' : 'Preview'}</button>
          <button type="button" className="btn" aria-label={`Edit ${l.title}`} onClick={() => startEdit(l)}>Edit</button>
          <button type="button" className="btn" aria-label={`Delete ${l.title}`} onClick={() => void remove(l)}>Delete</button>
          {reading === l.id && <div className="basis-full whitespace-pre-wrap rounded-xl px-3 py-2.5 text-[13px] shadow-inset">{l.body || 'No content yet.'}</div>}
          {editing === l.id && (
            <div className="basis-full">
              <label htmlFor="ls-et" className="mb-1 mt-2 block text-xs text-mute">Lesson title</label>
              <input id="ls-et" className="field mb-2" maxLength={120} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              <label htmlFor="ls-eb" className="mb-1 block text-xs text-mute">Lesson content</label>
              <textarea id="ls-eb" className="field mb-2 h-[200px]" maxLength={20000} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
              <div className="flex gap-2"><button type="button" className="btn btn-primary" onClick={() => void saveEdit()}>Save lesson</button><button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button></div>
            </div>
          )}
        </div>
      ))}

      <h3 className="mb-2 mt-4 text-sm font-semibold">Add a lesson</h3>
      <div className="mb-2 grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <div><label htmlFor="ls-tpl" className="mb-1 block text-xs text-mute">Start from a template</label>
          <select id="ls-tpl" className="field" value={template} onChange={(e) => pickTemplate(e.target.value as TemplateId)}>{LESSON_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          <div className="mt-1 text-xs text-mute">{LESSON_TEMPLATES.find((t) => t.id === template)?.hint}</div></div>
        <div><label htmlFor="ls-title" className="mb-1 block text-xs text-mute">Lesson title</label>
          <input id="ls-title" className="field" maxLength={120} placeholder={nextLessonTitle(lessons)} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
      </div>
      {data && !data.course && (
        <div className="mb-2 max-w-[260px]"><label htmlFor="ls-lang" className="mb-1 block text-xs text-mute">Language of this class</label>
          <select id="ls-lang" className="field" value={language} onChange={(e) => setLanguage(e.target.value)}>{LANGUAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      )}
      <label htmlFor="ls-body" className="mb-1 block text-xs text-mute">Lesson content</label>
      <textarea id="ls-body" className="field mb-2 h-[200px]" maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
      <button type="button" className="btn btn-primary" disabled={!data} onClick={() => void add()}>Add lesson</button>
      <Status msg={msg} />
    </section>
  );
}
