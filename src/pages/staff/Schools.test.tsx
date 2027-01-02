import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Schools from './Schools';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][] }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])) } };
});
const ok = (data: unknown) => ({ data, error: null });
const Where = () => { const l = useLocation(); return <div data-testid="where">{l.pathname} {JSON.stringify(l.state)}</div>; };
const renderPage = (url = '/') => render(<MemoryRouter initialEntries={[url]}><Routes><Route path="/" element={<Schools />} /><Route path="/accounts" element={<Where />} /></Routes></MemoryRouter>);

beforeEach(() => {
  h.log = [];
  const row = { id: 's2', name: 'Lakeside', code: 'LAK', is_active: true, learners: 1, tutors: 0, admins: 0, classes: 0 };
  h.tables = { school_directory: { data: [row], error: null, count: 1 }, schools: ok([{ code: 'JPS' }]) };
});

describe('Schools', () => {
  it('lists a school with its code and counts', async () => {
    renderPage();
    expect(await screen.findByText(/LAK · 0 tutor\(s\) · 1 learner\(s\)/)).toBeInTheDocument();
  });
  it('adds a school with a suggested code that avoids ones in use', async () => {
    renderPage();
    await screen.findByText('Lakeside');
    await userEvent.click(screen.getByRole('button', { name: 'Add school' }));
    await userEvent.type(screen.getByLabelText('School name'), 'Juja Preparatory School');
    await userEvent.click(screen.getByRole('button', { name: 'Add school' }));
    await waitFor(() => expect(h.log.find(([t, m]) => t === 'schools' && m === 'insert')?.[2][0]).toMatchObject({ code: 'JPS2' }));
  });
  it('searches name and code in the database', async () => {
    renderPage('/?q=lak');
    await screen.findByText('Lakeside');
    expect(h.log.find(([, m]) => m === 'or')?.[2][0]).toBe('name.ilike.%lak%,code.ilike.%lak%');
  });
});
