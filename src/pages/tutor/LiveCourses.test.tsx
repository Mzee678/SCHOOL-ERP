import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import LiveCourses from './LiveCourses';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => h.rpc(...a) } }));

const course = (over: Record<string, unknown> = {}) => ({
  slot_id: 'slot1', class_id: 'c1', class_name: 'Scratch Grade 7', school_name: 'Mary Hill School', course_id: 'k1', course_title: 'Scratch Grade 7 lessons',
  start_min: 960, end_min: 1020, code: 'HS5XCU', expires_at: '2026-12-16T15:00:00Z', joined: 3, class_size: 24, ...over,
});
const live = (...c: unknown[]) => ({ data: c, error: null });
const renderIt = () => render(<MemoryRouter><LiveCourses /></MemoryRouter>);
const flush = () => act(async () => { await Promise.resolve(); });

beforeEach(() => { h.rpc.mockReset(); h.rpc.mockResolvedValue(live()); vi.restoreAllMocks(); });
afterEach(() => vi.useRealTimers());

describe('LiveCourses', () => {
  it('says so when no course is on, and what will happen', async () => {
    renderIt();
    expect(await screen.findByText(/No course is on right now/)).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith('my_live_courses');
  });

  it('shows a course that is on, with its school, times, code and how many have joined', async () => {
    h.rpc.mockResolvedValue(live(course()));
    renderIt();
    expect(await screen.findByText('Scratch Grade 7')).toBeInTheDocument();
    expect(screen.getByText('Mary Hill School · 16:00 to 17:00')).toBeInTheDocument();
    expect(screen.getByText('HS5-XCU')).toBeInTheDocument();
    expect(screen.getByText('3 of 24 learners have unlocked it.')).toBeInTheDocument();
    expect(screen.getByText(/stops working at 18:00/)).toBeInTheDocument();
  });

  it('shows every course that is on at once', async () => {
    h.rpc.mockResolvedValue(live(course(), course({ slot_id: 'slot2', class_name: 'Java Grade 9', code: 'ABC234' })));
    renderIt();
    expect(await screen.findByText('Java Grade 9')).toBeInTheDocument();
    expect(screen.getByText('Scratch Grade 7')).toBeInTheDocument();
    expect(screen.getByText('ABC-234')).toBeInTheDocument();
  });

  it('opens the course', async () => {
    h.rpc.mockResolvedValue(live(course()));
    renderIt();
    expect(await screen.findByRole('link', { name: 'Open course Scratch Grade 7' })).toHaveAttribute('href', '/course/slot1');
  });

  it('copies the code without the dash', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    h.rpc.mockResolvedValue(live(course()));
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'Copy code' }));
    expect(writeText).toHaveBeenCalledWith('HS5XCU');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('ends the class after confirming, and the course goes away', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    h.rpc.mockResolvedValueOnce(live(course())).mockResolvedValueOnce({ data: { ended: true, joined: 3 }, error: null }).mockResolvedValue(live());
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'End class Scratch Grade 7' }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('locked out'));
    expect(h.rpc).toHaveBeenCalledWith('end_class', { p_slot: 'slot1' });
    expect(await screen.findByText('Scratch Grade 7 has ended. Your learners are locked out until the next code.')).toBeInTheDocument();
    expect(screen.queryByText('HS5-XCU')).not.toBeInTheDocument();
  });

  it('does nothing if the tutor changes their mind', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    h.rpc.mockResolvedValue(live(course()));
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'End class Scratch Grade 7' }));
    expect(h.rpc).not.toHaveBeenCalledWith('end_class', expect.anything());
    expect(screen.getByText('HS5-XCU')).toBeInTheDocument();
  });

  it('shows why the class could not be ended and keeps the course', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    h.rpc.mockResolvedValueOnce(live(course())).mockResolvedValueOnce({ data: null, error: { message: 'Only the tutor of this course can end the class.' } });
    renderIt();
    await userEvent.click(await screen.findByRole('button', { name: 'End class Scratch Grade 7' }));
    expect(await screen.findByText('Only the tutor of this course can end the class.')).toBeInTheDocument();
    expect(screen.getByText('HS5-XCU')).toBeInTheDocument();
  });

  it('shows a course by itself when its time comes, and keeps the count up to date', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    renderIt();
    await flush();
    expect(screen.getByText(/No course is on right now/)).toBeInTheDocument();
    h.rpc.mockResolvedValue(live(course()));
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(screen.getByText('HS5-XCU')).toBeInTheDocument();
    h.rpc.mockResolvedValue(live(course({ joined: 9 })));
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(screen.getByText('9 of 24 learners have unlocked it.')).toBeInTheDocument();
  });

  it('removes the course by itself once the class has ended somewhere else', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    h.rpc.mockResolvedValue(live(course()));
    renderIt();
    await flush();
    expect(screen.getByText('HS5-XCU')).toBeInTheDocument();
    h.rpc.mockResolvedValue(live());
    await act(async () => { vi.advanceTimersByTime(30000); });
    expect(screen.queryByText('HS5-XCU')).not.toBeInTheDocument();
  });

  it('explains quietly when the course codes have not been set up, without an alarm', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Could not find the function public.my_live_courses without parameters in the schema cache' } });
    renderIt();
    expect(await screen.findByText(/011_lesson_codes\.sql/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stops checking when it is taken off the page', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { unmount } = renderIt();
    await flush();
    unmount();
    h.rpc.mockClear();
    await act(async () => { vi.advanceTimersByTime(90000); });
    expect(h.rpc).not.toHaveBeenCalled();
  });
});
