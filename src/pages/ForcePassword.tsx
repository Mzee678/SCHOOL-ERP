import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Logo } from '../components/Icon';
import { supabase } from '../lib/supabase';
import { validateNewPassword } from '../lib/passwords';

export default function ForcePassword() {
  const { profile, refresh } = useAuth();
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!profile) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = validateNewPassword(pw, again, profile.username);
    if (problem) return setError(problem);
    setBusy(true);
    const a = await supabase.auth.updateUser({ password: pw });
    if (a.error) { setBusy(false); return setError(a.error.message); }
    const b = await supabase.from('profiles').update({ must_change_password: false }).eq('id', profile.id);
    if (b.error) { setBusy(false); return setError(b.error.message); }
    await refresh();
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="card mx-auto mt-[6vh] max-w-[440px] p-7" noValidate>
      <div className="mb-3 flex items-center gap-2.5"><Logo /><span className="font-semibold tracking-[1.5px]">BRAIN<b className="font-semibold text-coral">SPARK</b></span></div>
      <h1 className="m-0 text-xl font-semibold">Choose your own password</h1>
      <p className="mb-4 mt-1 text-xs text-mute">Hi {profile.display_name}. Your first password was given to you, so pick a new one only you know.</p>
      <label htmlFor="pw1" className="mb-1.5 block text-xs text-mute">New password (8 or more characters)</label>
      <input id="pw1" type="password" className="field mb-3" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
      <label htmlFor="pw2" className="mb-1.5 block text-xs text-mute">Type it again</label>
      <input id="pw2" type="password" className="field mb-3" value={again} onChange={(e) => setAgain(e.target.value)} autoComplete="new-password" />
      <div role="alert" className="mb-2 min-h-5 text-[13px] text-err">{error}</div>
      <button type="submit" disabled={busy} className="btn btn-primary w-full py-3 text-sm">{busy ? 'Saving...' : 'Save password'}</button>
    </form>
  );
}
