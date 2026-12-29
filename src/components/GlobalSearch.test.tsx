import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import GlobalSearch from './GlobalSearch';

interface Q { table: string; filters: [string, unknown[]][] }
const h = vi.hoisted(() => ({ handler: null as null | ((q: Q) => unknown), seen: [] as Q[] }));
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const q: Q = { table, filters: [] };
      const b: unknown = new Proxy({}, { get: (_t, prop: string) => {
        if (prop === 'then') { h.seen.push(q); return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(h.handler?.(q)).then(res, rej); }
        return (...args: unknown[]) => { q.filters.push([prop, args]); return b; };
      } });
      return b;
    },
  },
}));

const ok = (data: unknown) => ({ data, error: null });
const arg = (q: Q, method: string, i = 0) => q.filters.find(([m]) => m === method)?.[1][i];
const termOf = (q: Q) => String(arg(q, 'ilike', 1) ?? arg(q, 'or')).match(/%([^%]*)%/)?.[1] ?? '';
const Where = () => { const l = useLocation(); return <div data-testid="where">{l.pathname}{l.search}</div>; };
const renderIt = (admin = true) => render(<MemoryRouter><GlobalSearch admin={admin} /><Routes><Route path="*" element={<Where />} /></Routes></MemoryRouter>);
const typeIn = (value: string) => fireEvent.change(screen.getByRole('searchbox', { name: 'Search' }), { target: { value } });
const settle = (ms = 350) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

const everything = (q: Q) => {
  if (q.table === 'profiles') return ok(arg(q, 'eq', 1) === 'learner' ? [{ id: 'l1', display_name: 'Amina Noor', username: 'amina.noor08' }] : [{ id: 't1', display_name: 'Karla Mwangi', username: 'karla' }]);
  if (q.table === 'schools') return ok([{ id: 's1', name: 'Green Hill School' }]);
  return ok([{ id: 'c1', name: 'Grade 6 Python', schools: { name: 'Green Hill School' } }]);
};

beforeEach(() => { vi.useFakeTimers(); h.seen = []; h.handler = everything; });
afterEach(() => vi.useRealTimers());

describe('GlobalSearch', () => {
  it('waits for at least two characters before searching', async () => {
    renderIt();
    typeIn('a');
    await settle();
    expect(screen.getByText('Type at least 2 characters.')).toBeInTheDocument();
    expect(h.seen).toHaveLength(0);
  });

  it('waits until typing pauses, then makes one set of searches', async () => {
    renderIt();
    for (const v of ['am', 'ami', 'amin', 'amina']) { typeIn(v); await settle(100); }
    expect(h.seen).toHaveLength(0);
    await settle(300);
    expect(h.seen.filter((q) => q.table === 'schools')).toHaveLength(1);
    expect(termOf(h.seen.find((q) => q.table === 'schools') as Q)).toBe('amina');
  });

  it('shows the results grouped as learners, tutors, schools and classes', async () => {
    renderIt();
    typeIn('green');
    await settle();
    for (const g of ['Learners', 'Tutors', 'Schools', 'Classes']) expect(screen.getByRole('group', { name: g })).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Learners' })).getByText('amina.noor08')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Classes' })).getByText('Green Hill School')).toBeInTheDocument();
  });

  it('opens a learner in the accounts list', async () => {
    renderIt();
    typeIn('amina');
    await settle();
    await act(async () => { screen.getByRole('button', { name: /Amina Noor/ }).click(); });
    expect(screen.getByTestId('where')).toHaveTextContent('/accounts?role=learner&q=amina.noor08');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  });

  it('opens a tutor, a school and a class in their own lists', async () => {
    renderIt();
    typeIn('a');
    typeIn('green');
    await settle();
    await act(async () => { screen.getByRole('button', { name: /Karla Mwangi/ }).click(); });
    expect(screen.getByTestId('where')).toHaveTextContent('/accounts?role=tutor&q=karla');
    typeIn('green'); await settle();
    await act(async () => { within(screen.getByRole('group', { name: 'Schools' })).getByRole('button').click(); });
    expect(screen.getByTestId('where')).toHaveTextContent('/schools?q=Green%20Hill%20School');
    typeIn('green'); await settle();
    await act(async () => { within(screen.getByRole('group', { name: 'Classes' })).getByRole('button').click(); });
    expect(screen.getByTestId('where')).toHaveTextContent('/classes?q=Grade%206%20Python');
  });

  it('says when nothing was found', async () => {
    h.handler = () => ok([]);
    renderIt();
    typeIn('zzzz');
    await settle();
    expect(screen.getByText('No results for "zzzz".')).toBeInTheDocument();
  });

  it('shows the reason when a search fails', async () => {
    h.handler = (q) => (q.table === 'classes' ? { data: null, error: { message: 'permission denied' } } : ok([]));
    renderIt();
    typeIn('python');
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent('permission denied');
  });

  it('shows that it is searching while the answer is on its way', async () => {
    h.handler = () => new Promise(() => {});
    renderIt();
    typeIn('python');
    await settle();
    expect(screen.getByText('Searching...')).toBeInTheDocument();
  });

  it('opens the first result when Enter is pressed', async () => {
    renderIt();
    typeIn('amina');
    await settle();
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search' }), { key: 'Enter' });
    expect(screen.getByTestId('where')).toHaveTextContent('/accounts?role=learner&q=amina.noor08');
  });

  it('closes on Escape', async () => {
    renderIt();
    typeIn('amina');
    await settle();
    expect(screen.getByRole('region', { name: 'Search results' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('searchbox', { name: 'Search' }), { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Search results' })).not.toBeInTheDocument();
  });

  it('jumps to the search box on Ctrl+K and on Cmd+K', () => {
    renderIt();
    const input = screen.getByRole('searchbox', { name: 'Search' });
    expect(input).not.toHaveFocus();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    expect(input).toHaveFocus();
    input.blur();
    fireEvent.keyDown(document, { key: 'K', metaKey: true });
    expect(input).toHaveFocus();
  });

  it('does not search schools for a school administrator, who cannot open that list', async () => {
    renderIt(false);
    typeIn('green');
    await settle();
    expect(h.seen.some((q) => q.table === 'schools')).toBe(false);
    expect(screen.queryByRole('group', { name: 'Schools' })).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveAttribute('placeholder', 'Search learners, tutors, classes');
  });

  it('cannot be tricked into adding another filter by what is typed', async () => {
    renderIt();
    typeIn('x),role.eq.admin,(y');
    await settle();
    const or = String(arg(h.seen.find((q) => q.table === 'profiles') as Q, 'or'));
    expect(or).toBe('display_name.ilike.%x role.eq.admin y%,username.ilike.%x role.eq.admin y%');
  });

  it('ignores an answer that arrives late for something that is no longer typed', async () => {
    const late: { resolve: (v: unknown) => void }[] = [];
    h.handler = (q) => (termOf(q) === 'am'
      ? new Promise((res) => late.push({ resolve: () => res(q.table === 'profiles' ? ok([{ id: 'old', display_name: 'Old Result', username: 'old' }]) : ok([])) }))
      : (q.table === 'profiles' && arg(q, 'eq', 1) === 'learner' ? ok([{ id: 'new', display_name: 'New Result', username: 'new' }]) : ok([])));
    renderIt();
    typeIn('am'); await settle();
    typeIn('ami'); await settle();
    expect(screen.getByText('New Result')).toBeInTheDocument();
    await act(async () => { late.forEach((l) => l.resolve(null)); });
    expect(screen.queryByText('Old Result')).not.toBeInTheDocument();
    expect(screen.getByText('New Result')).toBeInTheDocument();
  });
});

