import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Classes from './Classes';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 't1' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const renderPage = () => render(<MemoryRouter><Classes /></MemoryRouter>);

beforeEach(() => {
  h.rpc.mockReset();
  h.rpc.mockResolvedValue({ data: [], error: null });
  h.tables = { classes: ok([{ id: 'c1', name: 'Grade 6 Python', grade_level: 6, status: 'active', class_codes: [{ code: 'K7QM3XPD', is_active: true }, { code: 'OLDCODE2', is_active: false }], class_memberships: [{ student_id: 'a' }, { student_id: 'b' }] }]) };
});

describe('Tutor classes', () => {
  it('lists classes with learner counts and the active code only', async () => {
    renderPage();
    expect(await screen.findByText('Grade 6 Python')).toBeInTheDocument();
    expect(screen.getByText(/2 learners/)).toBeInTheDocument();
    expect(screen.getByLabelText('Class code')).toHaveTextContent('K7QM-3XPD');
    expect(screen.queryByText(/OLDC/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open class' })).toHaveAttribute('href', '/class/c1');
  });
  it('creates a class with its grade', async () => {
    h.rpc.mockResolvedValue({ data: [], error: null });
    renderPage();
    await userEvent.type(await screen.findByLabelText('Class name'), 'Web club');
    await userEvent.selectOptions(screen.getByLabelText('Grade'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('create_class', { p_name: 'Web club', p_grade: 5, p_tutor: null }));
  });
  it('shows the server message when creating fails', async () => {
    h.rpc.mockImplementation(async (name: string) => (name === 'create_class' ? { data: null, error: { message: 'Give the class a name' } } : { data: [], error: null }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Give the class a name')).toBeInTheDocument();
  });
  it('tells a new tutor what to do', async () => {
    h.tables.classes = ok([]);
    renderPage();
    expect(await screen.findByText(/No classes yet/)).toBeInTheDocument();
  });
});
