import { useState, type FormEvent } from 'react';
import { describeCodeError, describeRedeem, normalizeCode, type RedeemResult } from '../../lib/lessonCode';
import { supabase } from '../../lib/supabase';

/** Where a learner types the code their tutor gave them to unlock today's lesson. */
export default function UnlockLesson({ onUnlocked }: { onUnlocked: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = normalizeCode(code);
    if (!clean) return;
    setBusy(true); setMsg(null);
    const { data, error } = await supabase.rpc('redeem_session_code', { p_code: clean });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: describeCodeError(error.message) });
    const result = (data ?? { ok: false, reason: 'invalid' }) as RedeemResult;
    setMsg({ ok: result.ok, text: describeRedeem(result) });
    if (result.ok) { setCode(''); onUnlocked(); }
  };

  return (
    <form className="card" onSubmit={(e) => void submit(e)} aria-label="Unlock a course">
      <h2 className="mb-1 mt-0 text-sm font-semibold">Unlock a course</h2>
      <p className="m-0 mb-3 text-xs text-mute">Your tutor gives you a code when the class starts. Type it here and the course appears below. When the class ends, it locks again until the next code.</p>
      <div className="flex flex-wrap gap-2.5">
        <label htmlFor="unlock-code" className="sr-only">Course code</label>
        <input id="unlock-code" className="field max-w-[220px] !py-2.5 font-semibold uppercase tracking-widest" placeholder="ABC-123" maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false}
          value={code} onChange={(e) => setCode(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={busy || normalizeCode(code) === ''}>{busy ? 'Checking...' : 'Unlock'}</button>
      </div>
      <div role="status" className={`mt-2 min-h-5 text-[13px] ${msg?.ok ? 'text-ok' : 'text-err'}`}>{msg?.text}</div>
    </form>
  );
}
