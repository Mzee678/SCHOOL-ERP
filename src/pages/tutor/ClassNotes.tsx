import { useRef, useState } from 'react';
import { useAuth } from '../../auth/AuthProvider';
import Status from '../../components/Status';
import { useAsync } from '../../hooks/useAsync';
import { useReload } from '../../hooks/useReload';
import { formatWhen } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { checkUpload, storagePath } from '../../lib/tutor';
import type { Msg } from './types';

interface Note { id: string; title: string; body: string; file_path: string | null; file_name: string | null; created_at: string }

export default function ClassNotes({ classId }: { classId: string }) {
  const { profile } = useAuth();
  const [v, reload] = useReload();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { data } = useAsync(async () => {
    const { data: rows, error } = await supabase.from('class_notes').select('id,title,body,file_path,file_name,created_at').eq('class_id', classId).order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (rows ?? []) as Note[];
  }, [classId, v]);

  const add = async () => {
    setMsg(null);
    if (!title.trim()) return setMsg({ ok: false, text: 'Give the note a title.' });
    const file = fileInput.current?.files?.[0] ?? null;
    if (file) { const problem = checkUpload(file); if (problem) return setMsg({ ok: false, text: problem }); }
    setBusy(true);
    let path: string | null = null;
    if (file) {
      path = storagePath(classId, file.name, crypto.randomUUID());
      const up = await supabase.storage.from('class-notes').upload(path, file, { contentType: file.type || undefined });
      if (up.error) { setBusy(false); return setMsg({ ok: false, text: up.error.message }); }
    }
    const { error } = await supabase.from('class_notes').insert({ class_id: classId, title: title.trim(), body, file_path: path, file_name: file?.name ?? null, created_by: profile?.id });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    setTitle(''); setBody(''); if (fileInput.current) fileInput.current.value = '';
    reload();
  };

  const open = async (path: string) => {
    const { data: s, error } = await supabase.storage.from('class-notes').createSignedUrl(path, 3600);
    if (error || !s) return setMsg({ ok: false, text: error?.message ?? 'Could not open that file.' });
    window.open(s.signedUrl, '_blank', 'noopener');
  };

  const remove = async (n: Note) => {
    if (!window.confirm('Delete this note?')) return;
    if (n.file_path) await supabase.storage.from('class-notes').remove([n.file_path]);
    const { error } = await supabase.from('class_notes').delete().eq('id', n.id);
    if (error) return setMsg({ ok: false, text: error.message });
    reload();
  };

  return (
    <section className="card"><h2 className="mb-3 mt-0 text-sm font-semibold">Notes and files</h2>
      <label htmlFor="nt-title" className="mb-1 block text-xs text-mute">Title</label>
      <input id="nt-title" className="field mb-3" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      <label htmlFor="nt-body" className="mb-1 block text-xs text-mute">Note (optional)</label>
      <textarea id="nt-body" className="field mb-3 h-[90px]" value={body} maxLength={20000} onChange={(e) => setBody(e.target.value)} />
      <label htmlFor="nt-file" className="mb-1 block text-xs text-mute">File (PDF, Word, PowerPoint, image or text, up to 10 MB)</label>
      <input id="nt-file" ref={fileInput} type="file" className="mb-3 block text-xs" accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.txt" />
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void add()}>Add to class</button>
      <Status msg={msg} />
      <div className="mt-2.5">
        {data?.length === 0 && <div className="text-mute">No notes yet.</div>}
        {data?.map((n) => (
          <div key={n.id} className="row-item"><div className="min-w-0 flex-1"><b>{n.title}</b>
            <small className="block text-xs text-mute">{formatWhen(n.created_at)}{n.file_name ? ` · ${n.file_name}` : ''}</small></div>
            {n.file_path && <button type="button" className="btn" onClick={() => void open(n.file_path!)}>Open</button>}
            <button type="button" className="btn" aria-label={`Delete ${n.title}`} onClick={() => void remove(n)}>Delete</button></div>
        ))}
      </div>
    </section>
  );
}
