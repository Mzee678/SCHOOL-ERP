import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Courses from './Courses';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][] }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 't1' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const course = { id: 'k1', title: 'Python basics', language: 'python', lessons: [{ id: 'l2', position: 2, title: 'Loops', body: 'for i in range' }, { id: 'l1', position: 1, title: 'Print', body: 'print()' }] };
const insertArg = (t: string) => h.log.find(([tt, m]) => tt === t && m === 'insert')?.[2][0];

beforeEach(() => { h.log = []; h.tables = { courses: ok([course]) }; window.confirm = vi.fn(() => true); });

describe('Tutor courses', () => {
  it('creates a course owned by the tutor', async () => {
    render(<Courses />);
    await userEvent.type(await screen.findByLabelText('Course title'), 'Web basics');
    await userEvent.selectOptions(screen.getByLabelText('Language'), 'javascript');
    await userEvent.click(screen.getByRole('button', { name: 'Create course' }));
    await waitFor(() => expect(insertArg('courses')).toBeDefined());
    expect(insertArg('courses')).toEqual({ created_by: 't1', title: 'Web basics', language: 'javascript', description: null });
  });
  it('needs a title', async () => {
    render(<Courses />);
    await userEvent.click(await screen.findByRole('button', { name: 'Create course' }));
    expect(screen.getByText('Give the course a title.')).toBeInTheDocument();
    expect(insertArg('courses')).toBeUndefined();
  });
  it('lists lessons in order and adds the next one after the last', async () => {
    render(<Courses />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons of Python basics' }));
    expect(screen.getAllByText(/^(Print|Loops)$/).map((e) => e.textContent)).toEqual(['Print', 'Loops']);
    await userEvent.type(screen.getByLabelText('New lesson title'), 'Functions');
    await userEvent.type(screen.getByLabelText('Lesson content'), 'def f(): pass');
    await userEvent.click(screen.getByRole('button', { name: 'Add lesson' }));
    await waitFor(() => expect(insertArg('lessons')).toBeDefined());
    expect(insertArg('lessons')).toEqual({ course_id: 'k1', position: 3, title: 'Functions', body: 'def f(): pass' });
  });
  it('asks before deleting a course', async () => {
    window.confirm = vi.fn(() => false);
    render(<Courses />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Python basics' }));
    expect(h.log.some(([, m]) => m === 'delete')).toBe(false);
  });

  it('offers Java and Arduino as course types, next to HTML, CSS, JavaScript, Python and Scratch', async () => {
    render(<Courses />);
    const select = (await screen.findByLabelText('Language')) as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(['HTML', 'CSS', 'JavaScript', 'Java', 'Python', 'Scratch', 'Arduino']);
  });
  it('creates an Arduino course', async () => {
    render(<Courses />);
    await userEvent.type(await screen.findByLabelText('Course title'), 'Arduino basics');
    await userEvent.selectOptions(screen.getByLabelText('Language'), 'arduino');
    await userEvent.click(screen.getByRole('button', { name: 'Create course' }));
    await waitFor(() => expect(insertArg('courses')).toMatchObject({ title: 'Arduino basics', language: 'arduino' }));
  });
});
