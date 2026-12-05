import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FamilyHome from './Home';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'f1', display_name: 'Mary James' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const links = (rows: unknown[]) => ({ family_links: ok(rows) });

beforeEach(() => {
  h.rpc.mockReset().mockResolvedValue({ data: null, error: null });
  h.tables = {
    ...links([{ student_id: 's1', status: 'approved', student: { display_name: 'Oliver James', username: 'oliver' } }]),
    class_memberships: ok([{ classes: { id: 'c1', name: 'Grade 6 Python' } }]),
    class_courses: ok([
      { class_id: 'c1', courses: { id: 'k1', title: 'Python basics', lessons: [{ id: 'l1' }, { id: 'l2' }] } },
      { class_id: 'other-child-class', courses: { id: 'k9', title: "Other child's course", lessons: [{ id: 'x' }] } },
    ]),
    progress_records: ok([{ lesson_id: 'l1' }]),
    assignments: ok([{ id: 'a1', class_id: 'c1' }, { id: 'a2', class_id: 'c1' }, { id: 'a3', class_id: 'other-child-class' }]),
    submissions: ok([{ assignment_id: 'a1', grade: 80 }]),
    user_achievements: ok([{ achievements: { title: 'First lesson' } }]),
    attendance: ok([{ class_id: 'c1', status: 'present' }, { class_id: 'c1', status: 'absent' }, { class_id: 'other-child-class', status: 'absent' }]),
    coding_projects: ok([{ id: 'p1', name: 'My web page', updated_at: '2026-11-01T10:00:00Z' }]),
  };
});

describe('Parent dashboard', () => {
  it("shows the linked child's progress", async () => {
    render(<FamilyHome />);
    const card = await screen.findByLabelText('Progress for Oliver James');
    expect(await within(card).findByText('Grade 6 Python')).toBeInTheDocument();
    expect(within(card).getByText('1 of 2')).toBeInTheDocument();
    expect(within(card).getByText('80/100')).toBeInTheDocument();
    expect(within(card).getByText('50%')).toBeInTheDocument();
    expect(within(card).getByText('1 of 2 lessons')).toBeInTheDocument();
    expect(within(card).getByText('First lesson')).toBeInTheDocument();
    expect(within(card).getByText(/My web page/)).toBeInTheDocument();
  });
  it("never mixes in another child's classes, courses or attendance", async () => {
    render(<FamilyHome />);
    const card = await screen.findByLabelText('Progress for Oliver James');
    await within(card).findByText('Grade 6 Python');
    expect(within(card).queryByText("Other child's course")).not.toBeInTheDocument();
    expect(within(card).getByText(/1 absent/)).toBeInTheDocument();
  });
  it('does not show a child whose link is still pending, and says so', async () => {
    h.tables = { ...h.tables, ...links([{ student_id: 's1', status: 'pending', student: null }]) };
    render(<FamilyHome />);
    expect(await screen.findByText(/No linked children yet/)).toBeInTheDocument();
    expect(screen.getByText('1 request(s) waiting for approval.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Progress for/)).not.toBeInTheDocument();
  });
  it('sends a link request for the typed username', async () => {
    h.tables = { ...h.tables, ...links([]) };
    render(<FamilyHome />);
    await userEvent.type(await screen.findByLabelText("Child's username"), 'oliver');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('request_family_link', { p_username: 'oliver' }));
    expect(await screen.findByText(/Request sent/)).toBeInTheDocument();
  });
  it('needs a username', async () => {
    h.tables = { ...h.tables, ...links([]) };
    render(<FamilyHome />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send request' }));
    expect(screen.getByText("Type your child's username.")).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });
  it('shows the server message if the username does not exist', async () => {
    h.tables = { ...h.tables, ...links([]) };
    h.rpc.mockResolvedValue({ data: null, error: { message: 'No learner has that username' } });
    render(<FamilyHome />);
    await userEvent.type(await screen.findByLabelText("Child's username"), 'nobody');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('No learner has that username')).toBeInTheDocument();
  });
});
