import { useState } from 'react';
import { useAsync } from '../hooks/useAsync';
import { supabase } from '../lib/supabase';

export default function AssignClass({ school, users }: { school: string; users: string[] }) {
  const [cls, setCls] = useState('');
  const [note, setNote] = useState('');
  const { data } = useAsync(async () => ((await supabase.from('classes').select('id,name').eq('school_id', school).order('name')).data ?? []) as { id: string; name: string }[], [school]);
  const assign = async () => {
    const chosen = data?.find((c) => c.id === cls);
    if (!chosen || !window.confirm(`Add ${users.length} learner(s) to ${chosen.name}?`)) return;
    const r = await supabase.rpc('assign_class', { p_users: users, p_class: cls });
    setNote(r.error ? r.error.message : `${r.data} learner(s) added.`);
  };
  return (
    <>
      <select aria-label="Class to assign" className="field !w-auto !py-2" value={cls} onChange={(e) => setCls(e.target.value)}><option value="">Class...</option>{data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <button type="button" className="btn" disabled={!cls} onClick={() => void assign()}>Add to class</button>
      {note && <span role="status" className="text-xs text-mute">{note}</span>}
    </>
  );
}
