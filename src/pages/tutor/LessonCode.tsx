import { useEffect, useState } from 'react';
import { CODE_OPENS_BEFORE_MIN, codeWindow, describeCodeError, formatCode } from '../../lib/lessonCode';
import { supabase } from '../../lib/supabase';
import { fromMinutes } from '../../lib/timetable';

interface CodeInfo { code: string; expires_at: string; joined: number; class_size: number }
const REFRESH_MS = 20000;
const TICK_MS = 30000;

const nairobiTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', minute: '2-digit' });

/**
 * The code for one of today's lessons. It appears ten minutes before the lesson, and the tutor gives it to the class.
 * The count of learners who have used it updates while the tutor watches.
 */
export default function LessonCode({ slot }: { slot: { id: string; weekday: number; start_min: number; end_min: number } }) {
  const [now, setNow] = useState(() => new Date());
  const [info, setInfo] = useState<CodeInfo | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const win = codeWindow(slot, now);

  useEffect(() => { const t = setInterval(() => setNow(new Date()), TICK_MS); return () => clearInterval(t); }, []);

  const open = win.state === 'open';
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const run = async () => {
      const { data, error: e } = await supabase.rpc('issue_session_code', { p_slot: slot.id });
      if (!alive) return;
      if (e) setError(describeCodeError(e.message)); else { setInfo(data as CodeInfo); setError(''); }
    };
    void run();
    const t = setInterval(() => void run(), REFRESH_MS);
    return () => { alive = false; clearInterval(t); };
  }, [open, slot.id]);

  const copy = async () => {
    if (!info) return;
    try { await navigator.clipboard.writeText(info.code); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError('Could not copy. Read the code out to your class instead.'); }
  };

  if (win.state === 'not-today') return null;
  const box = 'basis-full rounded-xl px-3.5 py-3 shadow-inset';
  if (win.state === 'early') return <div className={`${box} text-[13px] text-mute`}>Your lesson code appears at {fromMinutes(win.opensAtMin)}, {CODE_OPENS_BEFORE_MIN} minutes before the lesson starts.</div>;
  if (win.state === 'over') return <div className={`${box} text-[13px] text-mute`}>This lesson is over, so its code has expired.</div>;
  if (error && !info) return <div role="alert" className={`${box} text-[13px] text-err`}>{error}</div>;
  if (!info) return <div className={`${box} text-[13px] text-mute`}>Getting your lesson code...</div>;
  return (
    <div className={box} aria-label="Lesson code">
      <div className="flex flex-wrap items-center gap-3">
        <code className="text-[28px] font-semibold tracking-[0.2em]" aria-label={`Lesson code ${info.code.split('').join(' ')}`}>{formatCode(info.code)}</code>
        <button type="button" className="btn" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy code'}</button>
      </div>
      <div className="mt-1.5 text-xs text-mute">Give this code to your class. It works until {nairobiTime(info.expires_at)}.</div>
      <div className="mt-0.5 text-xs text-mute" role="status">{info.joined} of {info.class_size} learners have unlocked it.</div>
      {error && <div role="alert" className="mt-1 text-xs text-err">{error}</div>}
    </div>
  );
}
