import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Timetable from './Timetable';

const h = vi.hoisted(() => ({ tables: {} as Record<string, unknown>, log: [] as [string, string, unknown[]][], write: null as unknown }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: (t: string) => chain((calls: [string, unknown[]][]) => (calls.some(([m]) => m === 'insert' || m === 'update' || m === 'delete') ? h.write : h.tables[t] ?? { data: [], error: null }), (m, a) => h.log.push([t, m, a])) } };
});
const ok = (data: unknown = null) => ({ data, error: null });
const writes = (m: string) => h.log.filter(([t, x]) => t === 'timetable_slots' && x === m).map(([, , a]) => a[0] as Record<string, unknown>);

const slot = (id: string, over: Record<string, unknown> = {}) => ({
  id, class_id: 'c1', tutor_id: 't1', weekday: 1, start_min: 540, end_min: 600, room: null, note: null,
  classes: { name: 'HTML 1', grade_level: 1, schools: { name: 'Mary Hill School' } }, profiles: { display_name: 'Jane Doe' }, ...over,
});
beforeEach(() => {
  h.log = []; h.write = ok(); vi.restoreAllMocks();
  h.tables = {
    timetable_slots: ok([slot('s1', { room: 'Lab 2' }), slot('s2', { id: 's2', class_id: 'c2', tutor_id: 't2', weekday: 3, start_min: 840, end_min: 900, classes: { name: 'Java 9', grade_level: 9, schools: { name: 'Juja Prep' } }, profiles: { display_name: 'Peter Kamau' } })]),
    classes: ok([{ id: 'c1', name: 'HTML 1', grade_level: 1, tutor_id: 't1', schools: { name: 'Mary Hill School' } }, { id: 'c2', name: 'Java 9', grade_level: 9, tutor_id: null, schools: { name: 'Juja Prep' } }, { id: 'c3', name: 'Scratch 7', grade_level: 7, tutor_id: 't2', schools: null }]),
    profiles: ok([{ id: 't1', display_name: 'Jane Doe', username: 'jane' }, { id: 't2', display_name: 'Peter Kamau', username: 'peter' }]),
  };
});

const fill = async (o: { cls?: string; tutor?: string; day?: string; start?: string; end?: string }) => {
  if (o.cls) await userEvent.selectOptions(screen.getByLabelText('Class'), o.cls);
  if (o.tutor) await userEvent.selectOptions(screen.getByLabelText('Tutor'), o.tutor);
  if (o.day) await userEvent.selectOptions(screen.getByLabelText('Day'), o.day);
  if (o.start) await userEvent.type(screen.getByLabelText('Starts'), o.start);
  if (o.end) await userEvent.type(screen.getByLabelText('Ends'), o.end);
};

describe('Timetable (admin)', () => {
  it('shows the courses by day with class, school, tutor and room', async () => {
    render(<Timetable />);
    const mon = await screen.findByRole('region', { name: 'Monday' });
    expect(within(mon).getByText('09:00 to 10:00')).toBeInTheDocument();
    expect(within(mon).getByText('HTML 1')).toBeInTheDocument();
    expect(within(mon).getByText('Mary Hill School')).toBeInTheDocument();
    expect(within(mon).getByText(/Tutor Jane Doe · Lab 2/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Wednesday' })).getByText('Java 9')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Tuesday' })).not.toBeInTheDocument();
  });

  it('narrows to one tutor or one class', async () => {
    render(<Timetable />);
    await screen.findByRole('region', { name: 'Monday' });
    await userEvent.selectOptions(screen.getByLabelText('Show one tutor'), 't2');
    expect(screen.queryByRole('region', { name: 'Monday' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Wednesday' })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Show one class'), 'c1');
    expect(screen.getByText('No courses match that filter.')).toBeInTheDocument();
  });

  it('invites the first course when the timetable is empty', async () => {
    h.tables.timetable_slots = ok([]);
    render(<Timetable />);
    expect(await screen.findByText(/No courses on the timetable yet/)).toBeInTheDocument();
  });

  it('adds a course, filling in the class tutor on its own', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await fill({ cls: 'c3', day: '5', start: '10:00', end: '11:30' });
    expect(screen.getByLabelText('Tutor')).toHaveValue('t2');
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(await screen.findByText('Course added to the timetable.')).toBeInTheDocument();
    expect(writes('insert')[0]).toEqual({ class_id: 'c3', tutor_id: 't2', weekday: 5, start_min: 600, end_min: 690, room: null, note: null });
  });

  it('keeps a tutor that was chosen on purpose when the class changes', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await userEvent.selectOptions(screen.getByLabelText('Tutor'), 't1');
    await userEvent.selectOptions(screen.getByLabelText('Class'), 'c3');
    expect(screen.getByLabelText('Tutor')).toHaveValue('t1');
  });

  it('asks for the missing parts before saving anything', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(screen.getByText('Choose a class.')).toBeInTheDocument();
    await fill({ cls: 'c2' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(screen.getByText('Choose the tutor who will teach it.')).toBeInTheDocument();
    await fill({ tutor: 't2' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(screen.getByText('Choose a start time and an end time.')).toBeInTheDocument();
    await fill({ start: '10:00', end: '09:00' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(screen.getByText('The course must end after it starts.')).toBeInTheDocument();
    expect(writes('insert')).toHaveLength(0);
  });

  it('refuses a clash for the tutor without asking the database', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await fill({ cls: 'c3', tutor: 't1', day: '1', start: '09:30', end: '10:30' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(await screen.findByText('That tutor already has a course at that time.')).toBeInTheDocument();
    expect(writes('insert')).toHaveLength(0);
  });

  it('refuses a clash for the class', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await fill({ cls: 'c1', tutor: 't2', day: '1', start: '09:30', end: '10:30' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(await screen.findByText('That class already has a course at that time.')).toBeInTheDocument();
    expect(writes('insert')).toHaveLength(0);
  });

  it('allows back to back courses', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await fill({ cls: 'c1', tutor: 't1', day: '1', start: '10:00', end: '11:00' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(await screen.findByText('Course added to the timetable.')).toBeInTheDocument();
  });

  it('explains a clash the database catches', async () => {
    h.write = { data: null, error: { message: 'conflicting key value violates exclusion constraint "timetable_tutor_no_overlap"' } };
    render(<Timetable />);
    await screen.findByLabelText('Class');
    await fill({ cls: 'c3', tutor: 't2', day: '2', start: '10:00', end: '11:00' });
    await userEvent.click(screen.getByRole('button', { name: 'Add course' }));
    expect(await screen.findByText('That tutor already has a course at that time.')).toBeInTheDocument();
  });

  it('changes a course, and does not count the course as clashing with itself', async () => {
    render(<Timetable />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit HTML 1 on Monday at 09:00' }));
    expect(screen.getByLabelText('Starts')).toHaveValue('09:00');
    expect(screen.getByLabelText('Room or place (optional)')).toHaveValue('Lab 2');
    const start = screen.getByLabelText('Starts');
    await userEvent.clear(start);
    await userEvent.type(start, '09:15');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Course updated.')).toBeInTheDocument();
    expect(writes('update')[0]).toMatchObject({ class_id: 'c1', tutor_id: 't1', start_min: 555, end_min: 600, room: 'Lab 2' });
    expect(writes('update')[0]).not.toHaveProperty('course_id');
    expect(writes('insert')).toHaveLength(0);
  });

  it('can cancel a change', async () => {
    render(<Timetable />);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit HTML 1 on Monday at 09:00' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Add course' })).toBeInTheDocument();
    expect(screen.getByLabelText('Class')).toHaveValue('');
  });

  it('removes a course only after confirming', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<Timetable />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove HTML 1 on Monday at 09:00' }));
    expect(h.log.some(([, m]) => m === 'delete')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Remove HTML 1 on Monday at 09:00' }));
    expect(await screen.findByText('Course removed.')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('tells you when the timetable tables have not been set up yet', async () => {
    h.tables.timetable_slots = { data: null, error: { message: "Could not find the table 'public.timetable_slots' in the schema cache" } };
    render(<Timetable />);
    expect(await screen.findByRole('alert')).toHaveTextContent('010_timetable.sql');
  });

  it('has no course picker, because every course gets its lessons made for the tutor automatically', async () => {
    render(<Timetable />);
    await screen.findByLabelText('Class');
    expect(screen.queryByLabelText(/Course/)).not.toBeInTheDocument();
  });
});

