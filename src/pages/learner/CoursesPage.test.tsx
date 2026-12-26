import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CoursesPage from './CoursesPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][] }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));

const ok = (data: unknown) => ({ data, error: null });
const course = { id: 'k1', title: 'Python basics', language: 'python', lessons: [
  { id: 'l2', position: 2, title: 'Numbers', body: null },
  { id: 'l1', position: 1, title: 'Print and variables', body: 'Use print() to show text.' },
] };

beforeEach(() => {
  h.log = [];
  h.tables = { class_courses: ok([{ courses: course }, { courses: course }]), progress_records: ok([{ lesson_id: 'l1' }]) };
});

describe('CoursesPage', () => {
  it('shows each course once with its progress', async () => {
    render(<CoursesPage />);
    expect(await screen.findAllByText('Python basics')).toHaveLength(1);
    expect(screen.getByText(/50% complete/)).toBeInTheDocument();
  });

  it('lists lessons in order and marks finished ones', async () => {
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    expect(screen.getAllByRole('checkbox').map((b) => (b.parentElement as HTMLElement).textContent)).toEqual(['Print and variables', 'Numbers']);
    expect(boxes[0]).toBeChecked();
    expect(boxes[1]).not.toBeChecked();
  });

  it('ticking a lesson saves progress and updates the percentage', async () => {
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    await userEvent.click(screen.getByLabelText('Numbers'));
    await waitFor(() => expect(screen.getByText(/100% complete/)).toBeInTheDocument());
    expect(h.log).toContainEqual(['progress_records', 'insert', [{ student_id: 'u1', lesson_id: 'l2' }]]);
  });

  it('unticking removes the progress record', async () => {
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    await userEvent.click(screen.getByLabelText('Print and variables'));
    await waitFor(() => expect(screen.getByText(/0% complete/)).toBeInTheDocument());
    expect(h.log.some(([t, m]) => t === 'progress_records' && m === 'delete')).toBe(true);
  });

  it('lets the learner read a lesson', async () => {
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    expect(screen.queryByText('Use print() to show text.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Read' }));
    expect(screen.getByText('Use print() to show text.')).toBeInTheDocument();
  });

  it('undoes the tick and shows the error if saving fails', async () => {
    h.tables.progress_records = (calls: [string, unknown[]][]) =>
      (calls.some(([m]) => m === 'insert') ? { data: null, error: { message: 'permission denied' } } : ok([{ lesson_id: 'l1' }]));
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    await userEvent.click(screen.getByLabelText('Numbers'));
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
    expect(screen.getByLabelText('Numbers')).not.toBeChecked();
    expect(screen.getByText(/50% complete/)).toBeInTheDocument();
  });

  it('tells a learner with no courses what to do', async () => {
    h.tables.class_courses = ok([]);
    render(<CoursesPage />);
    expect(await screen.findByText(/No courses yet/)).toBeInTheDocument();
  });

  it('makes web links in a lesson clickable, so a lesson can point to Tinkercad or Scratch', async () => {
    h.tables.class_courses = ok([{ courses: { ...course, lessons: [{ id: 'l1', position: 1, title: 'Build it', body: 'Open https://www.tinkercad.com/circuits and wire an LED.' }] } }]);
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    await userEvent.click(screen.getByRole('button', { name: 'Read' }));
    const a = screen.getByRole('link', { name: 'https://www.tinkercad.com/circuits' });
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
