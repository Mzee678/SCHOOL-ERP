import { useState } from 'react';
import { joinClass } from '../../lib/api';
import { isPlausibleCode } from '../../lib/classCode';

export default function JoinClass() {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const join = async () => {
    if (!isPlausibleCode(code)) return setMsg({ ok: false, text: 'That class code does not look right.' });
    setBusy(true);
    try {
      const r = await joinClass(code);
      setMsg({ ok: true, text: `You joined ${r.name}.` });
      setCode('');
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
    setBusy(false);
  };

  return (
    <div>
      <h1 className="m-0 text-xl font-semibold">Join a class</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Ask your tutor for the class code.</p>
      <div className="card max-w-[480px]">
        <div className="flex gap-2">
          <input aria-label="Class code" className="field" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Class code, like K7QM-3XPD" maxLength={12} />
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void join()}>Join class</button>
        </div>
        <div role="alert" className={`mt-2 min-h-5 text-[13px] ${msg?.ok ? 'text-ok' : 'text-err'}`}>{msg?.text}</div>
      </div>
    </div>
  );
}
