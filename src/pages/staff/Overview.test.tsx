import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import StaffOverview from './Overview';

const h = vi.hoisted(() => ({ role: 'admin', byTable: {} as Record<string, unknown>, failExtras: false, undatedSchools: false, failCounts: false }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  const COUNTS: Record<string, number> = { schools: 2, classes: 5, coding_projects: 40, 'role=tutor': 4, 'role=learner': 120, 'role=family': 90, 'is_active=true': 200, 'is_active=false': 14 };
  return { supabase: { from: (t: string) => chain((calls: [string, unknown[]][]) => {
    const counting = calls.some(([m, a]) => m === 'select' && (a[1] as { head?: boolean } | undefined)?.head);
    const eq = calls.find(([m]) => m === 'eq')?.[1];
    if (counting) return h.failCounts ? { count: null, error: { message: 'counts are down' } } : { count: COUNTS[eq ? `${eq[0]}=${String(eq[1])}` : t] ?? 0, error: null };
    const select = String(calls.find(([m]) => m === 'select')?.[1][0] ?? '');
    if (t === 'schools' && h.undatedSchools && select.includes('created_at')) return { data: null, error: { message: 'column schools.created_at does not exist' } };
    if (h.failExtras && ['coding_projects', 'submissions', 'assignments'].includes(t)) return { data: null, error: { message: 'no access' } };
    return h.byTable[t] ?? { data: [], error: null };
  }) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'me', role: h.role, display_name: 'Boss' } }) }));
vi.mock('../tutor/ParentRequests', () => ({ default: () => <div>parent requests</div> }));
const ok = (data: unknown) => ({ data, error: null });
const renderPage = () => render(<MemoryRouter><StaffOverview /></MemoryRouter>);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-18T09:00:00Z'));
  h.role = 'admin'; h.failExtras = false; h.undatedSchools = false; h.failCounts = false;
  h.byTable = {
    schools: ok([{ id: 's1', name: 'Green Hill', created_at: '2026-10-02T10:00:00Z' }, { id: 's2', name: 'Lakeside', created_at: '2026-09-01T10:00:00Z' }]),
    student_profiles: ok([{ school_id: 's1' }, { school_id: 's1' }]),
    profiles: ok([{ id: 'u1', display_name: 'Amina Noor', username: 'amina', role: 'learner', created_at: '2026-11-01T10:00:00Z', student_profiles: { school_id: 's1', grade_level: 6 } }]),
    coding_projects: ok([{ id: 'p1', name: 'Cat page', updated_at: '2026-11-05T10:00:00Z', profiles: { display_name: 'Amina Noor' } }]),
    classes: ok([{ id: 'c1', name: 'HTML 1', created_at: '2026-10-20T10:00:00Z' }]),
    submissions: ok([{ id: 'x1', assignment_id: 'a1', submitted_at: '2026-11-06T10:00:00Z', profiles: { display_name: 'Amina Noor' } }]),
    assignments: ok([{ id: 'a1', title: 'Loops' }]),
  };
});
afterEach(() => vi.useRealTimers());

describe('Staff overview', () => {
  it('shows the platform numbers to the admin', async () => {
    renderPage();
    expect(await screen.findByText('Schools', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(screen.getByText('Parents')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage schools' })).toHaveAttribute('href', '/schools');
  });

  it('turns the numbers into links to the right filtered lists', async () => {
    renderPage();
    await screen.findByText('Schools', { selector: 'span' });
    const href = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(href('2 Schools')).toBe('/schools');
    expect(href('4 Tutors')).toBe('/accounts?role=tutor');
    expect(href('120 Learners')).toBe('/accounts?role=learner');
    expect(href('90 Parents')).toBe('/accounts?role=family');
    expect(href('5 Classes')).toBe('/classes');
    expect(href('200 Active accounts')).toBe('/accounts?status=active');
    expect(href('14 Inactive accounts')).toBe('/accounts?status=inactive');
  });

  it('leaves the saved projects number as plain text, because there is no list to open', async () => {
    renderPage();
    await screen.findByText('Projects saved');
    expect(screen.getByText('40')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Projects saved/ })).not.toBeInTheDocument();
  });

  it('shows how many accounts are active, from the real counts', async () => {
    renderPage();
    expect(await screen.findByText('200 active · 14 inactive · 93% active')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '200 active and 14 inactive accounts' })).toBeInTheDocument();
  });

  it('draws the learner growth chart from registration dates', async () => {
    renderPage();
    expect(await screen.findByRole('img', { name: 'Learners registered: 1 in total, 0 added this month.' })).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'Learners registered by month' });
    expect(within(table).getByText('Nov 2026').closest('tr')).toHaveTextContent('1');
  });

  it('lists recently registered learners with school and grade', async () => {
    renderPage();
    expect(await screen.findByText('amina · Green Hill · Grade 6')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/accounts?role=learner');
  });

  it('lists recently created schools with their learner counts', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Recently created schools' })).toBeInTheDocument();
    expect(screen.getByText('2 learner(s)')).toBeInTheDocument();
    expect(screen.getByText('Green Hill')).toBeInTheDocument();
  });

  it('says so when schools do not record when they were created, instead of inventing it', async () => {
    h.undatedSchools = true;
    renderPage();
    expect(await screen.findByText('The date each school was created is not recorded yet.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Schools' })).toBeInTheDocument();
  });

  it('shows recent submissions with the assignment name', async () => {
    renderPage();
    const card = (await screen.findByRole('heading', { name: 'Recent submissions' })).closest('section') as HTMLElement;
    expect(await within(card).findByText(/"Loops"/)).toBeInTheDocument();
    expect(within(card).getByText('Amina Noor')).toBeInTheDocument();
  });

  it('shows recent activity made from real records', async () => {
    renderPage();
    expect(await screen.findByText('Amina Noor saved the project Cat page')).toBeInTheDocument();
    expect(screen.getByText('The class HTML 1 was created')).toBeInTheDocument();
    expect(screen.getByText('Amina Noor was registered as a learner')).toBeInTheDocument();
  });

  it('still shows the numbers when the extra panels cannot be loaded', async () => {
    h.failExtras = true;
    renderPage();
    expect(await screen.findByText('120')).toBeInTheDocument();
    expect(screen.getByText('No assignments handed in yet.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows an error when the main numbers cannot be loaded', async () => {
    h.failCounts = true;
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('counts are down');
  });

  it('offers quick actions to add learners and tutors', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: 'Add learners' })).toHaveAttribute('href', '/accounts');
    expect(screen.getByRole('link', { name: 'Add a tutor' })).toHaveAttribute('href', '/accounts');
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
    expect(screen.queryByRole('heading', { name: /schools/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add learners' })).toHaveAttribute('href', '/accounts');
  });
});
