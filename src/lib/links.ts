export type Part = { type: 'text' | 'link'; value: string };

const URL_RE = /https?:\/\/[^\s<>"']+/gi;
const TRAILING = /[.,;:!?)\]]+$/;

/** Splits text into plain pieces and web links. Only http and https are ever turned into links. */
export function linkify(text: string): Part[] {
  const parts: Part[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const start = m.index ?? 0;
    const trailing = m[0].match(TRAILING)?.[0] ?? '';
    const url = m[0].slice(0, m[0].length - trailing.length);
    if (start > last) parts.push({ type: 'text', value: text.slice(last, start) });
    parts.push({ type: 'link', value: url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}

/** Hand-in links must be https, so learners cannot submit javascript: or plain http addresses. */
export function isHttpsUrl(value: string): boolean {
  try { return new URL(value.trim()).protocol === 'https:'; } catch { return false; }
}
