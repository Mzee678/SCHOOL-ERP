import { useState } from 'react';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { supabase } from '../../lib/supabase';
import type { Msg } from './types';

interface Req { family_id: string; student_id: string; family: { display_name: string; username: string } | null; student: { display_name: string; username: string } | null }

/** Parents ask to link to a child; a school, admin or the child's tutor approves or declines here. */
export default function ParentRequests() {
  const [v, reload] = useReload();
  const [msg, setMsg] = useState<Msg | null>(null);
  const { data } = useAsync(async () => {
    const { data: rows, error } = await supabase.from('family_links')
      .select('family_id,student_id,family:profiles!family_links_family_id_fkey(display_name,username),student:profiles!family_links_student_id_fkey(display_name,username)').eq('status', 'pending');
    if (error) throw new Error(error.message);
    return (rows ?? []) as unknown as Req[];
  }, [v]);

  const decide = async (r: Req, status: 'approved' | 'revoked') => {
    const { error } = await supabase.rpc('set_link_status', { p_family: r.family_id, p_student: r.student_id, p_status: status });
    if (error) return setMsg({ ok: false, text: error.message });
    setMsg({ ok: true, text: status === 'approved' ? 'Parent linked.' : 'Request declined.' });
    reload();
  };

  if (!data || data.length === 0) return null;
  return (
    <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Parent requests</h2>
      {data.map((r) => (
        <div key={`${r.family_id}-${r.student_id}`} className="row-item flex-wrap"><div className="min-w-0 flex-1">
          <b>{r.family?.display_name ?? 'A parent'}</b> <span className="text-mute">({r.family?.username})</span> wants to link to <b>{r.student?.display_name}</b></div>
          <button type="button" className="btn btn-primary" aria-label={`Approve ${r.family?.display_name}`} onClick={() => void decide(r, 'approved')}>Approve</button>
          <button type="button" className="btn" aria-label={`Decline ${r.family?.display_name}`} onClick={() => void decide(r, 'revoked')}>Decline</button></div>
      ))}
      <Status msg={msg} />
    </section>
  );
}
