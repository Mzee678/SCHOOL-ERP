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
  h.tables = {
    schools: ok([{ id: 's1', name: 'Green Hill' }, { id: 's2', name: 'Lakeside' }]),
    school_memberships: ok([{ school_id: 's1', member_role: 'school_admin' }, { school_id: 's1', member_role: 'tutor' }, { school_id: 's1', member_role: 'tutor' }]),
    student_profiles: ok([{ school_id: 's1' }, { school_id: 's1' }, { school_id: 's2' }, { school_id: null }]),
    classes: ok([{ school_id: 's1' }]),
  };
});

describe('Schools', () => {
  it('counts tutors, learners and classes per school, and flags a school with no administrator', async () => {
    renderPage();
    expect(await screen.findByText(/2 tutor\(s\) · 2 learner\(s\) · 1 class\(es\)$/)).toBeInTheDocument();
    expect(screen.getByText(/0 tutor\(s\) · 1 learner\(s\) · 0 class\(es\) · no administrator yet/)).toBeInTheDocument();
  });
  it('adds a school', async () => {
    renderPage();
    await userEvent.type(await screen.findByLabelText('School name'), 'New Academy');
    await userEvent.click(screen.getByRole('button', { name: 'Add school' }));
    await waitFor(() => expect(h.log.find(([t, m]) => t === 'schools' && m === 'insert')?.[2][0]).toEqual({ name: 'New Academy' }));
  });
  it('needs a name', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Add school' }));
    expect(screen.getByText('Give the school a name.')).toBeInTheDocument();
  });
  it('sends you to create the school administrator with the school already chosen', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Create administrator for Lakeside' }));
    expect((await screen.findByTestId('where')).textContent).toBe('/accounts {"role":"school","school":"s2"}');
  });

  describe('search', () => {
    it('narrows the list as you type', async () => {
      renderPage();
      await userEvent.type(await screen.findByRole('searchbox', { name: 'Search schools' }), 'lake');
      expect(screen.getByText('Lakeside')).toBeInTheDocument();
      expect(screen.queryByText('Green Hill')).not.toBeInTheDocument();
    });
    it('starts already filtered when the address has a search, as from the global search', async () => {
      renderPage('/?q=green');
      expect(await screen.findByText('Green Hill')).toBeInTheDocument();
      expect(screen.queryByText('Lakeside')).not.toBeInTheDocument();
    });
    it('says when nothing matches and lets you clear it', async () => {
      renderPage('/?q=zzz');
      expect(await screen.findByText('No schools match "zzz".')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
      expect(screen.getByText('Lakeside')).toBeInTheDocument();
    });
  });
});

