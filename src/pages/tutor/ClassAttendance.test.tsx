import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassAttendance from './ClassAttendance';
import type { ManagedClass } from './types';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }), rpc: h.rpc } };
});
const cls: ManagedClass = { id: 'c1', name: 'Grade 6', grade_level: 6, workspace_tabs: ['html'], workspace_html: '', announcement: '', class_codes: [], class_courses: [],
  class_memberships: [{ student_id: 's1', profiles: { display_name: 'Amina', username: 'amina' } }, { student_id: 's2', profiles: { display_name: 'Brian', username: 'brian' } }] };
beforeEach(() => { h.rpc.mockReset().mockResolvedValue({ data: 2, error: null }); h.tables = { attendance: { data: [], error: null } }; });

describe('ClassAttendance', () => {
  it('starts everyone as present', async () => {
    render(<ClassAttendance cls={cls} />);
    expect(await screen.findByLabelText('Status for Amina')).toHaveValue('present');
    expect(screen.getByLabelText('Status for Brian')).toHaveValue('present');
  });
  it('shows what was already saved for that day', async () => {
    h.tables.attendance = { data: [{ student_id: 's2', status: 'absent' }], error: null };
    render(<ClassAttendance cls={cls} />);
    await waitFor(() => expect(screen.getByLabelText('Status for Brian')).toHaveValue('absent'));
  });
  it('saves the whole class in one call, for the chosen date', async () => {
    render(<ClassAttendance cls={cls} />);
    await userEvent.selectOptions(await screen.findByLabelText('Status for Brian'), 'late');
    await userEvent.click(screen.getByRole('button', { name: 'Save attendance' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalled());
    const [name, args] = h.rpc.mock.calls[0];
    expect(name).toBe('save_attendance');
    expect(args.p_class).toBe('c1');
    expect(args.p_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(args.p_rows).toEqual([{ student_id: 's1', status: 'present' }, { student_id: 's2', status: 'late' }]);
    expect(await screen.findByText('Saved attendance for 2 learner(s).')).toBeInTheDocument();
  });
  it('cannot pick a future date', async () => {
    render(<ClassAttendance cls={cls} />);
    const date = (await screen.findByLabelText('Attendance date')) as HTMLInputElement;
    expect(date.max).toBe(date.value);
  });
  it('mark all present resets the choices', async () => {
    render(<ClassAttendance cls={cls} />);
    await userEvent.selectOptions(await screen.findByLabelText('Status for Amina'), 'absent');
    await userEvent.click(screen.getByRole('button', { name: 'Mark all present' }));
    expect(screen.getByLabelText('Status for Amina')).toHaveValue('present');
  });
  it('shows the server message when saving fails', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'You cannot take attendance for a future date' } });
    render(<ClassAttendance cls={cls} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save attendance' }));
    expect(await screen.findByText(/future date/)).toBeInTheDocument();
  });
  it('has nothing to save with no learners', async () => {
    render(<ClassAttendance cls={{ ...cls, class_memberships: [] }} />);
    expect(await screen.findByText('No learners yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save attendance' })).not.toBeInTheDocument();
  });
});
