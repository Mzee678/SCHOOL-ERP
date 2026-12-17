import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MyTimetable from './MyTimetable';

const h = vi.hoisted(() => ({ result: null as unknown, log: [] as [string, unknown[]][], rpc: vi.fn() }));
vi.mock('../../lib/supabase', async () => {
  const { chain } = await import('../../test/mockSupabase');
  return { supabase: { from: () => chain(() => h.result, (m, a) => h.log.push([m, a])), rpc: (...a: unknown[]) => h.rpc(...a) } };
});
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => ({ profile: { id: 'tutor1' } }) }));
const ok = (data: unknown) => ({ data, error: null });
const slot = (id: string, over: Record<string, unknown> = {}) => ({ id, class_id: 'c1', weekday: 1, start_min: 540, end_min: 600, room: null, note: null, classes: { name: 'HTML 1', grade_level: 1, schools: { name: 'Mary Hill School' } }, courses: null, ...over });
const renderIt = () => render(<MemoryRouter><MyTimetable /></MemoryRouter>);

beforeEach(() => {
  h.log = [];
  h.rpc.mockReset();
  h.rpc.mockResolvedValue({ data: { code: 'K7QM3X', expires_at: '2026-12-16T09:30:00Z', joined: 2, class_size: 20 }, error: null });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-16T07:00:00Z')); // Wednesday 10:00 in Nairobi
  h.result = ok([slot('a'), slot('b', { class_id: 'c2', weekday: 3, start_min: 840, end_min: 900, room: 'Lab 2', classes: { name: 'Java 9', grade_level: 9, schools: { name: 'Juja Prep' } }, courses: { title: 'Java basics' } })]);
});
afterEach(() => vi.useRealTimers());

describe('MyTimetable', () => {
  it('asks only for this tutor\'s own lessons', async () => {
    renderIt();
    await screen.findByText('My timetable');
    expect(h.log.some(([m, a]) => m === 'eq' && a[0] === 'tutor_id' && a[1] === 'tutor1')).toBe(true);
  });

  it('lists the lessons by day with the school, course and room', async () => {
    renderIt();
    const mon = await screen.findByRole('region', { name: 'Monday' });
    expect(within(mon).getByText('09:00 to 10:00')).toBeInTheDocument();
    expect(within(mon).getByText('HTML 1')).toBeInTheDocument();
    expect(within(mon).getByText('Mary Hill School')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Wednesday' })).getByText('Java basics · Lab 2')).toBeInTheDocument();
  });

  it('marks today', async () => {
    renderIt();
    const wed = await screen.findByRole('region', { name: 'Wednesday' });
    expect(within(wed).getByText('Today')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Monday' })).queryByText('Today')).not.toBeInTheDocument();
  });

  it('shows the next lesson', async () => {
    renderIt();
    const next = await screen.findByRole('region', { name: 'Next lesson' });
    expect(next).toHaveTextContent('Java 9');
    expect(next).toHaveTextContent('Today · 14:00 to 15:00');
  });

  it('says when a lesson is on right now', async () => {
    vi.setSystemTime(new Date('2026-12-16T11:30:00Z')); // Wednesday 14:30
    renderIt();
    const now = await screen.findByRole('region', { name: 'Next lesson' });
    expect(now).toHaveTextContent('On now');
    expect(now).toHaveTextContent('Java 9');
  });

  it('links each lesson to its class', async () => {
    renderIt();
    expect(await screen.findByRole('link', { name: 'Open Java 9' })).toHaveAttribute('href', '/class/c2');
  });

  it('explains an empty timetable', async () => {
    h.result = ok([]);
    renderIt();
    expect(await screen.findByText(/Nothing on your timetable yet/)).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Next lesson' })).not.toBeInTheDocument();
  });

  it('tells you when the timetable has not been set up yet', async () => {
    h.result = { data: null, error: { message: 'relation "public.timetable_slots" does not exist' } };
    renderIt();
    expect(await screen.findByRole('alert')).toHaveTextContent('010_timetable.sql');
  });

  it('tells the tutor when today\'s code will appear, and does not ask for it yet', async () => {
    renderIt(); // Wednesday 10:00, the Java lesson is at 14:00
    expect(await screen.findByText(/Your lesson code appears at 13:50/)).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('shows the code of a lesson that is about to start or on now, for today only', async () => {
    vi.setSystemTime(new Date('2026-12-16T11:30:00Z')); // Wednesday 14:30
    renderIt();
    const wed = await screen.findByRole('region', { name: 'Wednesday' });
    expect(await within(wed).findByText('K7Q-M3X')).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith('issue_session_code', { p_slot: 'b' });
    expect(within(screen.getByRole('region', { name: 'Monday' })).queryByText(/lesson code/i)).not.toBeInTheDocument();
  });
});

