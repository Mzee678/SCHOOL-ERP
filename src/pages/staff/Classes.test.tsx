import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StaffClasses from './Classes';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'me', role: 'school' } }) }));
const ok = (data: unknown) => ({ data, error: null });

beforeEach(() => {
  h.rpc.mockReset().mockResolvedValue({ data: [], error: null });
  h.tables = {
    classes: ok([{ id: 'c1', name: 'Grade 6 Python', grade_level: 6, status: 'active', schools: { name: 'Green Hill' }, profiles: { display_name: 'Karla' }, class_memberships: [{ student_id: 'a' }], class_codes: [{ code: 'K7QM3XPD', is_active: true }] }]),
    profiles: ok([{ id: 't1', display_name: 'Karla' }, { id: 't2', display_name: 'Peter' }]),
  };
});

describe('Staff classes', () => {
  it('lists each class with tutor, school, learners and code', async () => {
    render(<StaffClasses />);
    expect(await screen.findByText(/Tutor Karla · Green Hill · 1 learner\(s\)/)).toBeInTheDocument();
    expect(screen.getByLabelText('Code for Grade 6 Python')).toHaveTextContent('K7QM-3XPD');
  });
  it('creates a class for the chosen tutor', async () => {
    render(<StaffClasses />);
    await userEvent.type(await screen.findByLabelText('Class name'), 'Web club');
    await userEvent.selectOptions(screen.getByLabelText('Tutor'), 't2');
    await userEvent.selectOptions(screen.getByLabelText('Grade'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('create_class', { p_name: 'Web club', p_grade: 5, p_tutor: 't2' }));
  });
  it('shows the server message, for example when no tutor is chosen', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Choose a tutor' } });
    render(<StaffClasses />);
    await userEvent.click(await screen.findByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Choose a tutor')).toBeInTheDocument();
  });
  it('gets a new code', async () => {
    render(<StaffClasses />);
    await userEvent.click(await screen.findByRole('button', { name: 'New code for Grade 6 Python' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('rotate_class_code', { p_class: 'c1' }));
  });
});
