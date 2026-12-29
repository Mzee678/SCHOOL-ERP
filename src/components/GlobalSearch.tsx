import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MIN_SEARCH, SEARCH_DEBOUNCE_MS, cleanSearch } from '../lib/search';
import { supabase } from '../lib/supabase';
import { Icon } from './Icon';

interface Hit { id: string; title: string; sub: string; to: string }
interface Results { learners: Hit[]; tutors: Hit[]; schools: Hit[]; classes: Hit[] }
type State = 'idle' | 'loading' | 'done' | 'error';

const first = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);
const total = (r: Results) => r.learners.length + r.tutors.length + r.schools.length + r.classes.length;

async function run(q: string, admin: boolean): Promise<Results> {
  const like = `%${q}%`;
  const people = (role: 'learner' | 'tutor') =>
    supabase.from('profiles').select('id,display_name,username').eq('role', role).or(`display_name.ilike.${like},username.ilike.${like}`).order('display_name').limit(5);
  const nothing = Promise.resolve({ data: [] as { id: string; name: string }[], error: null });
  const [le, tu, sc, cl] = await Promise.all([
    people('learner'),
    people('tutor'),
    admin ? supabase.from('schools').select('id,name').ilike('name', like).order('name').limit(5) : nothing,
    supabase.from('classes').select('id,name,schools(name)').ilike('name', like).order('name').limit(5),
  ]);
  const failed = [le, tu, sc, cl].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  const person = (role: 'learner' | 'tutor') => (p: { id: string; display_name: string; username: string }): Hit => ({ id: p.id, title: p.display_name, sub: p.username, to: `/accounts?role=${role}&q=${encodeURIComponent(p.username)}` });
  return {
    learners: ((le.data ?? []) as { id: string; display_name: string; username: string }[]).map(person('learner')),
    tutors: ((tu.data ?? []) as { id: string; display_name: string; username: string }[]).map(person('tutor')),
    schools: ((sc.data ?? []) as { id: string; name: string }[]).map((s) => ({ id: s.id, title: s.name, sub: 'School', to: `/schools?q=${encodeURIComponent(s.name)}` })),
    classes: ((cl.data ?? []) as unknown as { id: string; name: string; schools: { name: string } | { name: string }[] | null }[]).map((c) => ({ id: c.id, title: c.name, sub: first(c.schools)?.name ?? 'Class', to: `/classes?q=${encodeURIComponent(c.name)}` })),
  };
}

/** Search across learners, tutors, schools and classes. Ctrl+K (or Cmd+K) jumps to it from anywhere. */
export default function GlobalSearch({ admin }: { admin: boolean }) {
  const nav = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState('');
  const [results, setResults] = useState<Results | null>(null);
  const q = cleanSearch(text);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); input.current?.select(); setOpen(true); }
    };
    const onDown = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  useEffect(() => {
    latest.current += 1;
    const mine = latest.current;
    if (q.length < MIN_SEARCH) { setState('idle'); setResults(null); return; }
    setState('loading');
    const t = setTimeout(() => {
      run(q, admin).then((r) => { if (mine === latest.current) { setResults(r); setState('done'); } })
        .catch((e: unknown) => { if (mine === latest.current) { setError(e instanceof Error ? e.message : 'Search failed.'); setState('error'); } });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q, admin]);

  const go = (to: string) => { setOpen(false); setText(''); nav(to); };
  const firstHit = results ? [...results.learners, ...results.tutors, ...results.schools, ...results.classes][0] : undefined;
  const groups: [string, Hit[]][] = results ? [['Learners', results.learners], ['Tutors', results.tutors], ['Schools', results.schools], ['Classes', results.classes]] : [];

  return (
    <div ref={box} className="relative w-full max-w-[460px]">
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute"><Icon name="search" className="h-4 w-4" /></span>
        <input ref={input} type="search" className="field !py-2.5 !pl-10 !pr-14" placeholder={admin ? 'Search learners, tutors, schools, classes' : 'Search learners, tutors, classes'} aria-label="Search" autoComplete="off"
          value={text} onChange={(e) => { setText(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); input.current?.blur(); } else if (e.key === 'Enter' && firstHit) { e.preventDefault(); go(firstHit.to); } }} />
        {text === '' && <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md px-1.5 py-0.5 text-[10px] text-mute shadow-soft md:block">Ctrl K</kbd>}
      </div>
      {open && text.trim() !== '' && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 max-h-[70vh] overflow-auto rounded-2xl bg-panel p-2 shadow-raised" role="region" aria-label="Search results" aria-live="polite">
          {q.length < MIN_SEARCH && <div className="px-3 py-2.5 text-[13px] text-mute">Type at least {MIN_SEARCH} characters.</div>}
          {q.length >= MIN_SEARCH && state === 'loading' && <div className="px-3 py-2.5 text-[13px] text-mute">Searching...</div>}
          {state === 'error' && <div role="alert" className="px-3 py-2.5 text-[13px] text-err">{error}</div>}
          {state === 'done' && results && total(results) === 0 && <div className="px-3 py-2.5 text-[13px] text-mute">No results for "{q}".</div>}
          {state === 'done' && groups.filter(([, hits]) => hits.length > 0).map(([label, hits]) => (
            <div key={label} role="group" aria-label={label}>
              <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-mute">{label}</div>
              {hits.map((h) => (
                <button key={h.id} type="button" className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border-0 bg-transparent px-3 py-2 text-left text-ink hover:bg-bg" onClick={() => go(h.to)}>
                  <span className="min-w-0 truncate font-semibold">{h.title}</span><span className="shrink-0 text-xs text-mute">{h.sub}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
