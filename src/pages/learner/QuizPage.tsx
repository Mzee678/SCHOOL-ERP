import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import Countdown from '../../components/Countdown';
import { useAsync } from '../../hooks/useAsync';
import { useCountdown } from '../../hooks/useCountdown';
import { useTimedSession } from '../../hooks/useTimedSession';
import { bestScore, collectAnswers } from '../../lib/quiz';
import { supabase } from '../../lib/supabase';
import { describeLimit } from '../../lib/timer';

interface Question { id: string; position: number; prompt: string; options: string[] }
interface Base { title: string; minutes: number | null; maxAttempts: number | null; scores: number[]; used: number; open: boolean }
interface Result { score: number; correct: number; total: number }

async function loadBase(qid: string, uid: string): Promise<Base> {
  const [z, at, ss] = await Promise.all([
    supabase.from('quizzes').select('id,title,time_limit_minutes,max_attempts').eq('id', qid).single(),
    supabase.from('quiz_attempts').select('score').eq('quiz_id', qid).eq('student_id', uid),
    supabase.from('timed_sessions').select('id,submitted_at').eq('kind', 'quiz').eq('item_id', qid).eq('student_id', uid),
  ]);
  const failed = [z, at, ss].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const quiz = z.data as { title: string; time_limit_minutes: number | null; max_attempts: number | null };
  const sessions = (ss.data ?? []) as { submitted_at: string | null }[];
  return {
    title: quiz.title, minutes: quiz.time_limit_minutes ?? null, maxAttempts: quiz.max_attempts ?? null,
    scores: ((at.data ?? []) as { score: number }[]).map((r) => r.score), used: sessions.length, open: sessions.some((s) => !s.submitted_at),
  };
}

async function loadQuestions(qid: string): Promise<Question[]> {
  const { data, error } = await supabase.from('quiz_questions').select('id,position,prompt,options').eq('quiz_id', qid).order('position');
  if (error) throw new Error(error.message);
  return (data ?? []) as Question[];
}

export default function QuizPage() {
  const { id: classId = '', qid = '' } = useParams();
  const { profile } = useAuth();
  const uid = profile?.id ?? '';
  const { data, error } = useAsync(() => loadBase(qid, uid), [qid, uid]);
  if (!data) return error ? <div role="alert" className="text-[13px] text-err">{error}</div> : <div className="text-mute">Loading...</div>;
  return <Runner key={qid} classId={classId} qid={qid} base={data} />;
}

function Runner({ classId, qid, base }: { classId: string; qid: string; base: Base }) {
  const timed = base.minutes !== null;
  const session = useTimedSession('quiz', qid, timed && base.open);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const sending = useRef(false);
  const resultRef = useRef<HTMLElement>(null);
  const running = !timed || session.state === 'running';
  const best = bestScore(base.scores);
  const exhausted = timed && base.maxAttempts !== null && base.used >= base.maxAttempts && !base.open;

  // the questions of a timed quiz are only released by the server once the clock has started
  useEffect(() => {
    if (!running || questions) return;
    loadQuestions(qid).then(setQuestions, (e: unknown) => setProblem(e instanceof Error ? e.message : String(e)));
  }, [running, questions, qid]);

  const submit = useCallback(async () => {
    if (sending.current || !questions) return;
    sending.current = true; setBusy(true); setProblem('');
    const { data, error } = await supabase.rpc('submit_quiz', { p_quiz: qid, p_answers: collectAnswers(questions.length, picked) });
    setBusy(false);
    if (error) {
      sending.current = false;
      setProblem(error.message);
      if (/time is up/i.test(error.message)) session.finish();
      return;
    }
    setResult(data as Result);
    session.finish();
  }, [questions, picked, qid, session]);

  // after submitting, bring the score into view so the learner does not have to hunt for it
  useEffect(() => { if (result) resultRef.current?.scrollIntoView?.({ block: 'start' }); }, [result]);

  const left = useCountdown(session.state === 'running' ? session.deadline : null, () => void submit());
  const locked = !!result || (timed && session.state === 'ended');

  return (
    <div>
      <div className="mb-2"><Link className="btn" to={`/class/${classId}`}>&larr; Back to class</Link></div>
      <h1 className="m-0 text-xl font-semibold">{base.title}{timed && <span className="ml-2 rounded-xl px-2.5 py-1 align-middle text-xs font-medium text-brand-ink shadow-soft">CAT</span>}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{best != null ? `Best score ${best}% · ${base.scores.length} attempt(s)` : timed ? 'Timed test' : 'Pick one answer for each question.'}</p>

      {result && (
        <section ref={resultRef} role="status" className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">{timed ? 'Submitted. Your score' : 'Your score'}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-block rounded-xl bg-panel px-3 py-1.5 text-lg shadow-soft">{result.score}%</span>
            <span className="text-mute">{result.correct} of {result.total} correct</span>
          </div>
        </section>
      )}
      {timed && !running && session.state !== 'ended' && (
        <section className="card max-w-[560px]"><h2 className="mb-2 mt-0 text-sm font-semibold">Before you start</h2>
          <ul className="mb-3 ml-4 list-disc text-[13px]">
            <li>You have <b>{describeLimit(base.minutes!)}</b>. The clock starts when you press Start and cannot be paused.</li>
            <li>{base.maxAttempts === null ? 'You can try this more than once.' : `Attempts used: ${base.used} of ${base.maxAttempts}.`}</li>
            <li>When the time ends, your answers are sent automatically.</li>
          </ul>
          {exhausted ? <div role="alert" className="text-[13px] text-err">No attempts left. Ask your tutor.</div>
            : <button type="button" className="btn btn-primary" onClick={() => void session.start()}>Start CAT</button>}
          {session.error && <div role="alert" className="mt-2 text-[13px] text-err">{session.error}</div>}
        </section>
      )}
      {timed && session.state === 'ended' && !result && (
        <div role="status" className="card text-[13px]">Your time for this CAT has ended.{problem ? '' : ' If you did not get to submit, ask your tutor.'}</div>
      )}
      {timed && session.state === 'running' && left !== null && <div className="sticky top-2 z-10 mb-3"><Countdown ms={left} label="Time left" /></div>}

      {running && !questions && !problem && <div className="text-mute">Loading questions...</div>}
      {questions?.map((q, i) => (
        <div key={q.id} role="group" aria-labelledby={`q-${q.id}`} className="card">
          <p id={`q-${q.id}`} className="m-0 mb-1.5 font-semibold">{i + 1}. {q.prompt}</p>
          {q.options.map((o, j) => (
            <label key={j} className="flex cursor-pointer items-center gap-2.5 px-1 py-2">
              <input type="radio" name={`q${i}`} value={j} checked={picked[i] === j} disabled={locked} onChange={() => setPicked((p) => ({ ...p, [i]: j }))} />{o}
            </label>
          ))}
        </div>
      ))}
      {questions && !locked && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void submit()}>Submit answers</button>}
      <div role="alert" className="mt-2 min-h-5 text-[13px] text-err">{problem}</div>
    </div>
  );
}
