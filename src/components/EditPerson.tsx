import { useState } from 'react';
import { supabase } from '../lib/supabase';

/** An Edit button that opens a small form for a person's name and gender. Usernames never change. */
export default function EditPerson({ id, name, onDone }: { id: string; name: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(name);
  const [gender, setGender] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setValue(name); setError(''); setBusy(true);
    const r = await supabase.from('profiles').select('gender').eq('id', id).maybeSingle();
    setBusy(false);
    if (r.error) return setError(r.error.message);
    setGender((r.data as { gender: string | null } | null)?.gender ?? '');
    setOpen(true);
  };
  const save = async () => {
    setError(''); setBusy(true);
    const r = await supabase.rpc('edit_person', { p_user: id, p_name: value, p_gender: gender });
    setBusy(false);
    if (r.error) return setError(r.error.message);
    setOpen(false); onDone();
  };

  return (
    <>
      {!open && <button type="button" className="btn" disabled={busy} aria-label={`Edit ${name}`} onClick={() => void start()}>Edit</button>}
      {open && <div className="flex w-full flex-wrap gap-2">
        <input aria-label="Full name" className="field !w-56 !py-2" maxLength={60} value={value} onChange={(e) => setValue(e.target.value)} />
        <select aria-label="Gender" className="field !w-auto !py-2" value={gender} onChange={(e) => setGender(e.target.value)}><option value="">Gender not set</option><option value="male">Male</option><option value="female">Female</option></select>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>Save</button>
        <button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button>
      </div>}
      {error && <div role="alert" className="w-full text-[13px] text-err">{error}</div>}
    </>
  );
}
