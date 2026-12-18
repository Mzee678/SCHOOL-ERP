import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CoursesPage from './CoursesPage';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], rpc: vi.fn(), unlocked: [] as string[] }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain(h.tables[t] ?? { data: [], error: null }, (m, a) => h.log.push([t, m, a])), rpc: (...a: unknown[]) => h.rpc(...a) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'u1' } }) }));

const ok = (data: unknown) => ({ data, error: null });
const course = { id: 'k1', title: 'Python basics', language: 'python', lessons: [
  { id: 'l2', position: 2, title: 'Numbers', body: null },
  { id: 'l1', position: 1, title: 'Print and variables', body: 'Use print() to show text.' },
] };

beforeEach(() => {
  h.log = [];
  h.rpc.mockReset();
  h.unlocked = [];
  h.rpc.mockImplementation(async (name: string) => (name === 'my_unlocked_courses' ? { data: h.unlocked, error: null } : { data: null, error: null }));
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

describe('CoursesPage: courses that are unlocked with a code', () => {
  const held = () => { h.tables.class_courses = ok([{ class_id: 'c1', courses: course }]); h.tables.timetable_slots = ok([{ class_id: 'c1', course_id: 'k1' }]); };
  const redeemWith = (result: unknown, unlockIt = false) => h.rpc.mockImplementation(async (name: string) => {
    if (name === 'my_unlocked_courses') return { data: h.unlocked, error: null };
    if (unlockIt) h.unlocked = ['k1'];
    return { data: result, error: null };
  });

  it('keeps a timetabled course out of sight until the learner has used the code', async () => {
    held();
    render(<CoursesPage />);
    expect(await screen.findByText(/No courses yet/)).toBeInTheDocument();
    expect(screen.queryByText('Python basics')).not.toBeInTheDocument();
  });

  it('shows it while the class is running for this learner', async () => {
    held(); h.unlocked = ['k1'];
    render(<CoursesPage />);
    expect(await screen.findByText('Python basics')).toBeInTheDocument();
  });

  it('hides it again by itself once the tutor ends the class', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    held(); h.unlocked = ['k1'];
    render(<CoursesPage />);
    expect(await screen.findByText('Python basics')).toBeInTheDocument();
    h.unlocked = [];
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(await screen.findByText(/No courses yet/)).toBeInTheDocument();
    expect(screen.queryByText('Python basics')).not.toBeInTheDocument();
    vi.useRealTimers();
  });

  it('keeps the ticks the learner made while the course was open', async () => {
    held(); h.unlocked = ['k1'];
    render(<CoursesPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Lessons' }));
    const [first, second] = screen.getAllByRole('checkbox');
    expect(first).toBeChecked();          // already finished when the page loaded
    expect(second).not.toBeChecked();
    await userEvent.click(second);
    expect(screen.getAllByRole('checkbox')[1]).toBeChecked();
    expect(screen.getAllByRole('checkbox')[0]).toBeChecked();
  });

  it('still shows a course the tutor gave the class by hand', async () => {
    h.tables.class_courses = ok([{ class_id: 'c1', courses: course }]);
    h.tables.timetable_slots = ok([{ class_id: 'c1', course_id: 'someone-else' }]);
    render(<CoursesPage />);
    expect(await screen.findByText('Python basics')).toBeInTheDocument();
  });

  it('shows every course as before if the timetable has not been set up yet', async () => {
    h.tables.class_courses = ok([{ class_id: 'c1', courses: course }]);
    h.tables.timetable_slots = { data: null, error: { message: 'relation "public.timetable_slots" does not exist' } };
    h.rpc.mockImplementation(async () => ({ data: null, error: { message: 'Could not find the function public.my_unlocked_courses without parameters in the schema cache' } }));
    render(<CoursesPage />);
    expect(await screen.findByText('Python basics')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('unlocks a course with a code and shows it', async () => {
    held();
    redeemWith({ ok: true, course_id: 'k1', course_title: 'Python basics' }, true);
    render(<CoursesPage />);
    await screen.findByText(/No courses yet/);
    await userEvent.type(screen.getByLabelText('Course code'), 'k7q-m3x');
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText('Unlocked: Python basics. You can find it below.')).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith('redeem_session_code', { p_code: 'K7QM3X' });
    expect(await screen.findByText('Python basics', { selector: 'b' })).toBeInTheDocument();
    expect(screen.getByLabelText('Course code')).toHaveValue('');
  });

  it.each([
    ['invalid', /not right/], ['expired', /expired/], ['ended', /class has ended.*next code/], ['locked', /Too many wrong tries/],
  ])('explains a %s code', async (reason, text) => {
    held();
    redeemWith({ ok: false, reason });
    render(<CoursesPage />);
    await userEvent.type(await screen.findByLabelText('Course code'), 'ABC234');
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByLabelText('Course code')).toHaveValue('ABC234');
    expect(screen.queryByText('Python basics')).not.toBeInTheDocument();
  });

  it('does nothing for an empty code', async () => {
    render(<CoursesPage />);
    await screen.findByLabelText('Course code');
    expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();
    expect(h.rpc).not.toHaveBeenCalledWith('redeem_session_code', expect.anything());
  });

  it('says when the codes have not been set up yet', async () => {
    h.rpc.mockImplementation(async (name: string) => (name === 'redeem_session_code'
      ? { data: null, error: { message: 'Could not find the function public.redeem_session_code(p_code) in the schema cache' } }
      : { data: [], error: null }));
    render(<CoursesPage />);
    await userEvent.type(await screen.findByLabelText('Course code'), 'ABC234');
    await userEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    expect(await screen.findByText(/011_lesson_codes\.sql/)).toBeInTheDocument();
  });
});
