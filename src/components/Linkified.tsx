import { linkify } from '../lib/links';

/** Shows text with web links made clickable. Everything else stays plain text. */
export default function Linkified({ text }: { text: string }) {
  return (
    <>
      {linkify(text).map((p, i) => p.type === 'link'
        ? <a key={i} href={p.value} target="_blank" rel="noopener noreferrer" className="break-all text-accd underline">{p.value}</a>
        : <span key={i}>{p.value}</span>)}
    </>
  );
}
