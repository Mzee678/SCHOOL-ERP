import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import SchoolPage from './SchoolPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], rename: { data: [{ id: 's1' }], error: null } as unknown }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain((calls: [string, unknown[]][]) => {
    if (t === 'schools' && calls.some(([m]) => m === 'update')) return h.rename;
    // two different questions go to profiles: learners of this school, and the tutors and administrators
    if (t === 'profiles') return calls.some(([m]) => m === 'in') ? h.tables.staff : h.tables.learners;
    return h.tables[t] ?? { data: [], error: null };
  }, (m, a) => h.log.push([t, m, a])) } };
});
vi.mock('../../lib/download', () => ({ downloadText: vi.fn() }));
const ok = (data: unknown) => ({ data, error: null });
const Where = () => { const l = useLocation(); return <div data-testid="where">{l.pathname} {JSON.stringify(l.state)}</div>; };
const renderPage = (path = '/schools/s1') => render(
  <MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/schools/:id" element={<SchoolPage />} /><Route path="/schools" element={<div>all schools</div>} /><Route path="/accounts" element={<Where />} />
  </Routes></MemoryRouter>,
);

beforeEach(() => {
  h.log = [];
  h.rename = ok([{ id: 's1' }]);
  h.tables = {
    schools: ok([{ id: 's1', name: 'Green Hill' }]),
    school_memberships: ok([
      { id: 'm1', school_id: 's1', user_id: 'a1', member_role: 'school_admin' },
      { id: 'm2', school_id: 's1', user_id: 't1', member_role: 'tutor' },
      { id: 'm3', school_id: 's1', user_id: 't2', member_role: 'tutor' },
    ]),
    staff: ok([
      { id: 'a1', username: 'grace.w', display_name: 'Grace Wanjiru', role: 'school', is_active: true },
      { id: 't1', username: 'jane.doe', display_name: 'Jane Doe', role: 'tutor', is_active: true },
      { id: 't2', username: 'peter.k', display_name: 'Peter Kamau', role: 'tutor', is_active: false },
      { id: 'x9', username: 'other.school', display_name: 'Not Here', role: 'tutor', is_active: true },
    ]),
    learners: ok([
      { id: 'l1', username: 'amina.noor08', display_name: 'Amina Noor', role: 'learner', is_active: true, student_profiles: { grade_level: 6, school_id: 's1' } },
      { id: 'l2', username: 'brian.m11', display_name: 'Brian Mwangi', role: 'learner', is_active: true, student_profiles: [{ grade_level: 5, school_id: 's1' }] },
    ]),
    classes: ok([
      { id: 'c1', name: 'Python Grade 6', grade_level: 6, profiles: { display_name: 'Jane Doe' }, class_memberships: [{ student_id: 'l1' }], class_codes: [{ code: 'K7QM3XPD', is_active: true }] },
      { id: 'c2', name: 'Web club', grade_level: null, profiles: null, class_memberships: [], class_codes: [] },
    ]),
  };
});

describe('School page', () => {
  it('shows the school, its counts and the people who belong to it', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Green Hill' })).toBeInTheDocument();
    const stat = (label: string) => screen.getAllByText(label).find((e) => e.tagName === 'SPAN')?.previousElementSibling as HTMLElement;
    expect(stat('Administrators')).toHaveTextContent('1');
    expect(stat('Tutors')).toHaveTextContent('2');
    expect(stat('Learners')).toHaveTextContent('2');
    expect(stat('Classes')).toHaveTextContent('2');
    expect(screen.getByText('Grace Wanjiru')).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
    expect(screen.getByText('Amina Noor')).toBeInTheDocument();
    expect(screen.getByText('Grade 5')).toBeInTheDocument();
    expect(screen.getByText('peter.k · suspended')).toBeInTheDocument();
  });

  it('only asks for learners of this school and does not list tutors from other schools', async () => {
    renderPage();
    await screen.findByText('Amina Noor');
    expect(screen.queryByText('Not Here')).not.toBeInTheDocument();
    expect(h.log.some(([t, m, a]) => t === 'profiles' && m === 'eq' && a[0] === 'student_profiles.school_id' && a[1] === 's1')).toBe(true);
    expect(h.log.some(([t, m, a]) => t === 'classes' && m === 'eq' && a[0] === 'school_id' && a[1] === 's1')).toBe(true);
  });

  it('says what needs attention', async () => {
    renderPage();
    const box = await screen.findByRole('region', { name: 'Needs attention' });
    expect(box).toHaveTextContent('1 class has no learners yet.');
    expect(box).not.toHaveTextContent('No school administrator');
  });

  it('flags a school with no administrator', async () => {
    h.tables.school_memberships = ok([{ id: 'm2', school_id: 's1', user_id: 't1', member_role: 'tutor' }]);
    renderPage();
    expect(await screen.findByRole('region', { name: 'Needs attention' })).toHaveTextContent('No school administrator yet');
    expect(screen.getByText('No administrator yet.')).toBeInTheDocument();
  });

  it('searches the people', async () => {
    renderPage();
    await userEvent.type(await screen.findByRole('searchbox', { name: 'Search people' }), 'brian');
    expect(screen.getByText('Brian Mwangi')).toBeInTheDocument();
    expect(screen.queryByText('Amina Noor')).not.toBeInTheDocument();
    expect(screen.queryByText('Jane Doe')).not.toBeInTheDocument();
    expect(screen.getByText('(1 of 2)')).toBeInTheDocument();
  });

  it('shows the classes with their join codes', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Classes' }));
    expect(screen.getByLabelText('Code for Python Grade 6')).toHaveTextContent('K7QM-3XPD');
    expect(screen.getByText(/Tutor not set/)).toBeInTheDocument();
  });

  it('opens on the tab named in the address', async () => {
    renderPage('/schools/s1?tab=classes');
    expect(await screen.findByText('Python Grade 6')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Classes' })).toHaveAttribute('aria-selected', 'true');
  });

  it('shows this school\'s class report', async () => {
    h.tables.assignments = ok([{ id: 'a1', class_id: 'c1' }]);
    h.tables.submissions = ok([{ assignment_id: 'a1', grade: 80 }]);
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Reports' }));
    const row = (await screen.findAllByText('Python Grade 6')).map((e) => e.closest('tr')).find(Boolean) as HTMLElement;
    expect(row).toHaveTextContent('80/100');
    expect(h.log.some(([t, m, a]) => t === 'classes' && m === 'eq' && a[1] === 's1')).toBe(true);
  });

  it('sends you to create accounts with the school already chosen', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Add learners' }));
    expect((await screen.findByTestId('where')).textContent).toBe('/accounts {"role":"learner","school":"s1"}');
  });

  it('asks for a school administrator for this school', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Create school administrator' }));
    expect((await screen.findByTestId('where')).textContent).toBe('/accounts {"role":"school","school":"s1"}');
  });

  it('renames the school', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const input = screen.getByLabelText('School name');
    await userEvent.clear(input);
    await userEvent.type(input, 'Green Hill Academy');
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));
    await waitFor(() => expect(h.log.find(([t, m]) => t === 'schools' && m === 'update')?.[2][0]).toEqual({ name: 'Green Hill Academy' }));
    expect(screen.queryByLabelText('School name')).not.toBeInTheDocument();
  });

  it('says so when the rename is not allowed instead of pretending it worked', async () => {
    h.rename = ok([]);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText(/name was not changed/)).toBeInTheDocument();
    expect(screen.getByLabelText('School name')).toBeInTheDocument();
  });

  it('needs a real name to rename', async () => {
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Rename' }));
    const input = screen.getByLabelText('School name');
    await userEvent.clear(input);
    await userEvent.type(input, 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('Give the school a name.')).toBeInTheDocument();
    expect(h.log.some(([, m]) => m === 'update')).toBe(false);
  });

  it('handles a school that does not exist', async () => {
    h.tables.schools = ok([]);
    renderPage('/schools/nope');
    expect(await screen.findByText('That school was not found.')).toBeInTheDocument();
    expect(within(document.body).getByRole('link', { name: 'All schools' })).toBeInTheDocument();
  });

  it('shows a database error', async () => {
    h.tables.school_memberships = { data: null, error: { message: 'permission denied' } };
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
  });
});
