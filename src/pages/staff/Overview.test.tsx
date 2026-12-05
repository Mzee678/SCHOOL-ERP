import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StaffOverview from './Overview';

const h = vi.hoisted(() => ({ role: 'admin', byTable: {} as Record<string, unknown> }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  // head count queries get a count; list queries get rows
  return { supabase: { from: (t: string) => chain((calls: [string, unknown[]][]) => {
    const counting = calls.some(([m, a]) => m === 'select' && (a[1] as { head?: boolean } | undefined)?.head);
    const role = calls.find(([m]) => m === 'eq')?.[1][1];
    if (counting) return { count: ({ schools: 2, classes: 5, coding_projects: 40 } as Record<string, number>)[t] ?? ({ tutor: 4, learner: 120, family: 90 } as Record<string, number>)[String(role)] ?? 0, error: null };
    return h.byTable[t] ?? { data: [], error: null };
  }) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'me', role: h.role, display_name: 'Boss' } }) }));
vi.mock('../tutor/ParentRequests', () => ({ default: () => <div>parent requests</div> }));
const ok = (data: unknown) => ({ data, error: null });
const renderPage = () => render(<MemoryRouter><StaffOverview /></MemoryRouter>);

beforeEach(() => {
  h.role = 'admin';
  h.byTable = {
    schools: ok([{ id: 's1', name: 'Green Hill' }]),
    student_profiles: ok([{ school_id: 's1' }, { school_id: 's1' }]),
    profiles: ok([{ display_name: 'Amina Noor', username: 'amina', role: 'learner', created_at: '2026-11-01T10:00:00Z' }]),
  };
});

describe('Staff overview', () => {
  it('shows the platform numbers to the admin', async () => {
    renderPage();
    expect(await screen.findByText('Schools', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('Parents')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage schools' })).toHaveAttribute('href', '/schools');
  });
  it('lists schools with learner counts and the newest accounts', async () => {
    renderPage();
    expect(await screen.findByText('2 learner(s)')).toBeInTheDocument();
    expect(screen.getByText(/amina · learner/)).toBeInTheDocument();
  });
  it('shows parent requests', async () => {
    renderPage();
    expect(await screen.findByText('parent requests')).toBeInTheDocument();
  });
  it('gives a school administrator a smaller overview without platform-only numbers or links', async () => {
    h.role = 'school';
    renderPage();
    await screen.findByText('Learners', { selector: 'span' });
    expect(screen.queryByText('Parents')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Manage schools' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create accounts' })).toHaveAttribute('href', '/accounts');
  });
});
