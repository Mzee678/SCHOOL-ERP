import { Link, useParams } from 'react-router-dom';
import { useAsync } from '../../hooks/useAsync';
import { supabase } from '../../lib/supabase';
import { FRAME_SANDBOX, toolByKey, toolsFor } from '../../lib/tools';

/** An external coding space chosen by the tutor: shown inside the page when the site allows it, otherwise opened in its own tab. */
export default function ToolPage() {
  const { id = '', tool: key = '' } = useParams();
  const { data, error } = useAsync(async () => {
    const { data: row, error: e } = await supabase.from('classes').select('id,name,tools').eq('id', id).single();
    if (e) throw new Error(e.message);
    return row as { id: string; name: string; tools?: string[] };
  }, [id]);

  if (!data) return error ? <div role="alert" className="text-[13px] text-err">{error}</div> : <div className="text-mute">Loading...</div>;
  const tool = toolByKey(key);
  const allowed = !!tool && tool.mode !== 'builtin' && toolsFor(data.tools).some((t) => t.key === tool.key);
  const back = <div className="mb-2"><Link className="btn" to={`/class/${data.id}`}>&larr; Back to {data.name}</Link></div>;

  if (!tool || !allowed || !tool.url) {
    return <div>{back}<div role="alert" className="card text-[13px]">This coding space is not part of this class.</div></div>;
  }

  return (
    <div>
      {back}
      <h1 className="m-0 text-xl font-semibold">{tool.name}</h1>
      <p className="mb-4 mt-1 text-xs text-mute">{data.name} · {tool.blurb}</p>
      <section className="card"><h2 className="mb-2 mt-0 text-sm font-semibold">When you are finished</h2>
        <p className="m-0 text-[13px]">{tool.handIn}</p>
        <p className="mb-0 mt-2 text-xs text-mute">Then open the assignment from your class page and hand it in there. This tool is run by another company, so do not type your full name, phone number or address into it.</p>
      </section>
      {tool.mode === 'embed' ? (
        <>
          <iframe title={tool.name} src={tool.url} sandbox={FRAME_SANDBOX} referrerPolicy="no-referrer" allowFullScreen
            className="h-[72vh] min-h-[480px] w-full rounded-2xl border border-line bg-white" />
          <p className="mt-2 text-xs text-mute">If the editor does not load, <a className="text-accd underline" href={tool.url} target="_blank" rel="noopener noreferrer">open {tool.name} in a new tab</a>.</p>
        </>
      ) : (
        <section className="card text-center">
          <p className="mb-3 mt-0 text-[13px]">{tool.name} cannot run inside another website, so it opens in its own tab. Come back here when you are done.</p>
          <a className="btn btn-primary inline-block px-6 py-3 text-sm" href={tool.url} target="_blank" rel="noopener noreferrer">Open {tool.name}</a>
        </section>
      )}
    </div>
  );
}
