import { useRef, useState } from 'react';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { supabase } from '../../lib/supabase';
import { describeLimit } from '../../lib/timer';
import { buildQuestions, parseMinutes } from '../../lib/tutor';
import type { Msg } from './types';

interface Draft { key: number; prompt: string; options: string[]; correct: number }
interface Quiz { id: string; title: string; time_limit_minutes: number | null; max_attempts: number | null }
interface ResultRow { studentId: string; name: string; best: number | null; tries: number; unfinished: boolean }

export default function ClassQuizzes({ classId }: { classId: string }) {
  const [v, reload] = useReload();
  const keys = useRef(1);
  const blank = (): Draft => ({ key: keys.current++, prompt: '', options: ['', '', '', ''], correct: 0 });
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('');
  const [attempts, setAttempts] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>(() => [blank()]);
  const [results, setResults] = useState<{ quiz: Quiz; rows: ResultRow[] } | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data } = useAsync(async () => {
    const { data: rows, error } = await supabase.from('quizzes').select('id,title,time_limit_minutes,max_attempts').eq('class_id', classId).order('title');
    if (error) throw new Error(error.message);
    return (rows ?? []) as Quiz[];
  }, [classId, v]);

  const change = (key: number, patch: Partial<Draft>) => setDrafts((d) => d.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const save = async () => {
    setMsg(null);
    const limit = parseMinutes(minutes, 240);
    if (!limit.ok) return setMsg({ ok: false, text: 'Time limit must be a whole number of minutes from 1 to 240, or empty for no limit.' });
    const built = buildQuestions(drafts);
    if ('error' in built) return setMsg({ ok: false, text: built.error });
    const { error } = await supabase.rpc('save_quiz', { p_class: classId, p_title: title, p_questions: built.questions, p_minutes: limit.value, p_attempts: attempts ? Number(attempts) : null });
    if (error) return setMsg({ ok: false, text: error.message });
    setTitle(''); setMinutes(''); setAttempts(''); setDrafts([blank()]); setMsg({ ok: true, text: 'Quiz saved.' }); reload();
  };
  const remove = async (id: string) => {
    if (!window.confirm('Delete this quiz and its results?')) return;
    const { error } = await supabase.from('quizzes').delete().eq('id', id);
    if (error) return setMsg({ ok: false, text: error.message });
    setResults(null); reload();
  };
  const showResults = async (quiz: Quiz) => {
    const [at, ss] = await Promise.all([
      supabase.from('quiz_attempts').select('student_id,score,profiles(display_name)').eq('quiz_id', quiz.id),
      supabase.from('timed_sessions').select('student_id,submitted_at,profiles(display_name)').eq('kind', 'quiz').eq('item_id', quiz.id),
    ]);
    const failed = [at, ss].find((r) => r.error);
    if (failed?.error) return setMsg({ ok: false, text: failed.error.message });
    const by = new Map<string, ResultRow>();
    const row = (id: string, name: string) => by.get(id) ?? { studentId: id, name, best: null, tries: 0, unfinished: false };
    for (const r of (at.data ?? []) as unknown as { student_id: string; score: number; profiles: { display_name: string } | null }[]) {
      const o = row(r.student_id, r.profiles?.display_name ?? 'Learner'); o.best = Math.max(o.best ?? 0, r.score); o.tries += 1; by.set(r.student_id, o);
    }
    for (const r of (ss.data ?? []) as unknown as { student_id: string; submitted_at: string | null; profiles: { display_name: string } | null }[]) {
      const o = row(r.student_id, r.profiles?.display_name ?? 'Learner');
      if (!r.submitted_at) o.unfinished = true;
      if (o.tries === 0 && !r.submitted_at) o.tries = 0;
      by.set(r.student_id, o);
    }
    setResults({ quiz, rows: [...by.values()] });
  };
  const retry = async (quiz: Quiz, r: ResultRow) => {
    if (!window.confirm(`Let ${r.name} try again?`)) return;
    const { error } = await supabase.rpc('allow_retry', { p_kind: 'quiz', p_item: quiz.id, p_student: r.studentId });
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: `${r.name} can try again.` });
    void showResults(quiz);
  };

  return (
    <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Quizzes and CATs</h2>
      {data?.length === 0 && <div className="text-mute">No quizzes yet.</div>}
      {data?.map((q) => (
        <div key={q.id} className="row-item"><div className="min-w-0 flex-1"><b>{q.title}</b>
          {q.time_limit_minutes ? <span className="ml-2 rounded-xl px-2 py-0.5 text-[11px] text-brand-ink shadow-soft">CAT {describeLimit(q.time_limit_minutes)}</span> : null}
          <small className="block text-xs text-mute">{q.max_attempts ? `${q.max_attempts} attempt${q.max_attempts === 1 ? '' : 's'} allowed` : 'Unlimited attempts'}</small></div>
          <button type="button" className="btn" aria-label={`Results for ${q.title}`} onClick={() => void showResults(q)}>Results</button>
          <button type="button" className="btn" aria-label={`Delete ${q.title}`} onClick={() => void remove(q.id)}>Delete</button></div>
      ))}
      {results && (
        <div className="mt-2">{results.rows.length === 0 ? <div className="text-mute">Nobody has tried it yet.</div>
          : results.rows.map((r) => (
            <div key={r.studentId} className="row-item"><div className="min-w-0 flex-1"><b>{r.name}</b>
              <small className="block text-xs text-mute">{r.tries} attempt(s){r.unfinished ? ' · started, not submitted' : ''}</small></div>
              {r.best !== null && <span className="rounded-xl px-3 py-1.5 text-xs shadow-soft">Best {r.best}%</span>}
              {(results.quiz.time_limit_minutes || results.quiz.max_attempts) && <button type="button" className="btn" aria-label={`Allow retry for ${r.name}`} onClick={() => void retry(results.quiz, r)}>Allow retry</button>}</div>
          ))}</div>
      )}
      <h3 className="mb-2 mt-5 text-sm font-semibold">New quiz or CAT</h3>
      <label htmlFor="qz-title" className="mb-1 block text-xs text-mute">Title</label>
      <input id="qz-title" className="field mb-2" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      <div className="mb-2 grid grid-cols-2 gap-3 max-md:grid-cols-1">
        <div><label htmlFor="qz-min" className="mb-1 block text-xs text-mute">Time limit in minutes (a timed quiz is a CAT)</label>
          <input id="qz-min" inputMode="numeric" className="field" placeholder="No limit" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></div>
        <div><label htmlFor="qz-att" className="mb-1 block text-xs text-mute">Attempts allowed</label>
          <select id="qz-att" className="field" value={attempts} onChange={(e) => setAttempts(e.target.value)}><option value="">Unlimited</option><option value="1">1 attempt</option><option value="2">2 attempts</option><option value="3">3 attempts</option></select></div>
      </div>
      {drafts.map((d, i) => (
        <fieldset key={d.key} className="my-2.5 rounded-2xl p-3 shadow-inset">
          <legend className="px-1 text-xs text-mute">Question {i + 1}</legend>
          <input aria-label={`Question ${i + 1}`} className="field mb-2" placeholder="Type the question" maxLength={300} value={d.prompt} onChange={(e) => change(d.key, { prompt: e.target.value })} />
          {d.options.map((o, j) => (
            <div key={j} className="mb-1.5 flex items-center gap-2">
              <input type="radio" name={`correct-${d.key}`} aria-label={`Correct answer ${j + 1} for question ${i + 1}`} checked={d.correct === j} onChange={() => change(d.key, { correct: j })} />
              <input aria-label={`Option ${j + 1} of question ${i + 1}`} className="field !py-2" placeholder={`Option ${j + 1}${j < 2 ? '' : ' (optional)'}`} maxLength={150} value={o}
                onChange={(e) => change(d.key, { options: d.options.map((x, k) => (k === j ? e.target.value : x)) })} />
            </div>
          ))}
          <div className="text-xs text-mute">Tick the circle next to the correct answer.</div>
          <button type="button" className="btn mt-1.5" disabled={drafts.length === 1} onClick={() => setDrafts((all) => all.filter((x) => x.key !== d.key))}>Remove question {i + 1}</button>
        </fieldset>
      ))}
      <div className="flex gap-2">
        <button type="button" className="btn" onClick={() => setDrafts((d) => [...d, blank()])}>Add question</button>
        <button type="button" className="btn btn-primary" onClick={() => void save()}>Save quiz</button>
      </div>
      <Status msg={msg} />
    </section>
  );
}
