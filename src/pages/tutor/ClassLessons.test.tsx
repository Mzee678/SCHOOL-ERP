import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ClassLessons from './ClassLessons';
import { LESSON_TEMPLATES } from '../../lib/lessonTemplates';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], update: null as unknown }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain((calls: [string, unknown[]][]) => {
    if (calls.some(([m]) => m === 'update')) return h.update;
    if (t === 'courses' && calls.some(([m]) => m === 'insert')) return { data: { id: 'c-new' }, error: null };
    return h.tables[t] ?? { data: [], error: null };
  }, (m, a) => h.log.push([t, m, a])) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'tutor1' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const inserts = (table: string) => h.log.filter(([t, m]) => t === table && m === 'insert').map(([, , a]) => a[0] as Record<string, unknown>);
const renderIt = () => render(<ClassLessons classId="k1" classTitle="Scratch Grade 7" />);
const lesson1 = { id: 'l1', position: 1, title: 'Lesson 1', body: 'WHAT WE WILL LEARN\n- loops' };
const withCourse = (lessons: unknown[], assigned = true) => {
  h.tables.courses = ok([{ id: 'c1', lessons }]);
  h.tables.class_courses = ok(assigned ? [{ course_id: 'c1' }] : []);
};

beforeEach(() => { h.log = []; h.tables = { courses: ok([]), class_courses: ok([]) }; h.update = ok([{ id: 'l1' }]); vi.restoreAllMocks(); });

describe('ClassLessons', () => {
  it('invites the tutor to add Lesson 1 when there are none', async () => {
    renderIt();
    expect(await screen.findByText('No lessons yet. Add Lesson 1 below.')).toBeInTheDocument();
    expect(screen.getByLabelText('Lesson title')).toHaveAttribute('placeholder', 'Lesson 1');
  });

  it('lists the lessons in order and suggests the next number', async () => {
    withCourse([{ id: 'l2', position: 2, title: 'Lesson 2', body: '' }, lesson1]);
    renderIt();
    const rows = await screen.findAllByText(/^Lesson \d$/);
    expect(rows.map((r) => r.textContent)).toEqual(['Lesson 1', 'Lesson 2']);
    expect(screen.getByPlaceholderText('Lesson 3')).toBeInTheDocument();
  });

  it('fills the box from a template', async () => {
    renderIt();
    await userEvent.selectOptions(await screen.findByLabelText('Start from a template'), 'hands-on');
    expect((screen.getByLabelText('Lesson content') as HTMLTextAreaElement).value).toBe(LESSON_TEMPLATES.find((t) => t.id === 'hands-on')!.body);
    expect(screen.getByText('Learners follow steps and write code.')).toBeInTheDocument();
  });

  it('asks before a template replaces what the tutor already wrote, and keeps their text on no', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderIt();
    await userEvent.type(await screen.findByLabelText('Lesson content'), 'my own notes');
    await userEvent.selectOptions(screen.getByLabelText('Start from a template'), 'concept');
    expect(confirm).toHaveBeenCalled();
    expect(screen.getByLabelText('Lesson content')).toHaveValue('my own notes');
    expect(screen.getByLabelText('Start from a template')).toHaveValue('blank');
  });

  it('does not ask when switching between templates the tutor has not touched', async () => {
    const confirm = vi.spyOn(window, 'confirm');
    renderIt();
    await userEvent.selectOptions(await screen.findByLabelText('Start from a template'), 'concept');
    await userEvent.selectOptions(screen.getByLabelText('Start from a template'), 'revision');
    expect(confirm).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Lesson content')).toHaveValue(LESSON_TEMPLATES.find((t) => t.id === 'revision')!.body);
  });

  it('creates the class course, gives it to the class, and adds Lesson 1', async () => {
    renderIt();
    await userEvent.selectOptions(await screen.findByLabelText('Start from a template'), 'concept');
    await userEvent.click(screen.getByRole('button', { name: 'Add lesson' }));
    expect(await screen.findByText(/Lesson 1 added/)).toBeInTheDocument();
    expect(inserts('courses')[0]).toMatchObject({ created_by: 'tutor1', title: 'Scratch Grade 7 lessons', language: 'scratch', description: 'class-lessons:k1' });
    expect(inserts('class_courses')[0]).toEqual({ class_id: 'k1', course_id: 'c-new' });
    expect(inserts('lessons')[0]).toMatchObject({ course_id: 'c-new', position: 1, title: 'Lesson 1' });
    expect(String(inserts('lessons')[0].body)).toContain('KEY IDEAS');
  });

  it('lets the tutor choose the language the first time', async () => {
    renderIt();
    await userEvent.selectOptions(await screen.findByLabelText('Language of this class'), 'python');
    await userEvent.click(screen.getByRole('button', { name: 'Add lesson' }));
    await waitFor(() => expect(inserts('courses')[0]).toMatchObject({ language: 'python' }));
  });

  it('adds the next lesson to the same course without making another', async () => {
    withCourse([lesson1]);
    renderIt();
    await userEvent.type(await screen.findByLabelText('Lesson title'), 'Loops');
    await userEvent.click(screen.getByRole('button', { name: 'Add lesson' }));
    await screen.findByText(/Loops added/);
    expect(inserts('courses')).toHaveLength(0);
    expect(inserts('class_courses')).toHaveLength(0);
    expect(inserts('lessons')[0]).toMatchObject({ course_id: 'c1', position: 2, title: 'Loops' });
    expect(screen.queryByLabelText('Language of this class')).not.toBeInTheDocument();
  });

  it('gives the course to the class if an earlier attempt stopped half way', async () => {
    withCourse([], false);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Add lesson' }));
    await screen.findByText(/Lesson 1 added/);
    expect(inserts('courses')).toHaveLength(0);
    expect(inserts('class_courses')[0]).toEqual({ class_id: 'k1', course_id: 'c1' });
  });

  it('previews a lesson', async () => {
    withCourse([lesson1]);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Preview Lesson 1' }));
    expect(document.body.textContent).toContain('WHAT WE WILL LEARN');
    await userEvent.click(screen.getByRole('button', { name: 'Preview Lesson 1' }));
  });

  it('edits a lesson instead of deleting it', async () => {
    withCourse([lesson1]);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Lesson 1' }));
    expect(screen.getByLabelText('Lesson content', { selector: '#ls-eb' })).toHaveValue(lesson1.body);
    const title = screen.getByLabelText('Lesson title', { selector: '#ls-et' });
    await userEvent.clear(title);
    await userEvent.type(title, 'Lesson 1: Loops');
    await userEvent.click(screen.getByRole('button', { name: 'Save lesson' }));
    expect(await screen.findByText('Lesson saved.')).toBeInTheDocument();
    const upd = h.log.find(([t, m]) => t === 'lessons' && m === 'update');
    expect(upd?.[2][0]).toMatchObject({ title: 'Lesson 1: Loops', body: lesson1.body });
    expect(h.log.some(([, m]) => m === 'delete')).toBe(false);
  });

  it('says so when an edit is not allowed instead of pretending it worked', async () => {
    withCourse([lesson1]); h.update = ok([]);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Lesson 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save lesson' }));
    expect(await screen.findByText(/was not changed/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save lesson' })).toBeInTheDocument();
  });

  it('needs a title when editing', async () => {
    withCourse([lesson1]);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Lesson 1' }));
    await userEvent.clear(screen.getByLabelText('Lesson title', { selector: '#ls-et' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save lesson' }));
    expect(screen.getByText('Give the lesson a title.')).toBeInTheDocument();
    expect(h.log.some(([, m]) => m === 'update')).toBe(false);
  });

  it('deletes a lesson only after confirming', async () => {
    withCourse([lesson1]);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Lesson 1' }));
    expect(h.log.some(([, m]) => m === 'delete')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Delete Lesson 1' }));
    await waitFor(() => expect(h.log.some(([t, m]) => t === 'lessons' && m === 'delete')).toBe(true));
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('shows a database error', async () => {
    h.tables.courses = { data: null, error: { message: 'permission denied' } };
    renderIt();
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied');
  });
});
