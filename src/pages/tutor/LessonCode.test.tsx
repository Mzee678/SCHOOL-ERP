import { act, render, screen } from '@testing-library/react';
import LessonCode from './LessonCode';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../../lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => h.rpc(...a) } }));

const lesson = { id: 's1', weekday: 3, start_min: 540, end_min: 600 }; // Wednesday 09:00 to 10:00 Nairobi
const code = (over: Record<string, unknown> = {}) => ({ data: { code: 'K7QM3X', expires_at: '2026-12-16T08:00:00Z', joined: 3, class_size: 24, ...over }, error: null });
const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const clock = (iso: string) => vi.setSystemTime(new Date(iso));

beforeEach(() => {
  h.rpc.mockReset(); h.rpc.mockResolvedValue(code());
  vi.useFakeTimers();
  clock('2026-12-16T06:00:00Z'); // Wednesday 09:00 Nairobi, the lesson has just started
});
afterEach(() => vi.useRealTimers());

describe('LessonCode', () => {
  it('asks for the code when the lesson is on and shows it in two halves', async () => {
    render(<LessonCode slot={lesson} />);
    await flush();
    expect(screen.getByText('K7Q-M3X')).toBeInTheDocument();
    expect(h.rpc).toHaveBeenCalledWith('issue_session_code', { p_slot: 's1' });
  });

  it('says until when it works, in Nairobi time, and how many have used it', async () => {
    render(<LessonCode slot={lesson} />);
    await flush();
    expect(screen.getByText('Give this code to your class. It works until 11:00.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('3 of 24 learners have unlocked it.');
  });

  it('shows nothing on a day when the lesson is not on', () => {
    clock('2026-12-15T06:00:00Z'); // Tuesday
    const { container } = render(<LessonCode slot={lesson} />);
    expect(container).toBeEmptyDOMElement();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('waits until ten minutes before the lesson, then says when', () => {
    clock('2026-12-16T05:30:00Z'); // 08:30
    render(<LessonCode slot={lesson} />);
    expect(screen.getByText('Your lesson code appears at 08:50, 10 minutes before the lesson starts.')).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('asks for the code by itself when the time comes while the page is open', async () => {
    clock('2026-12-16T05:45:00Z'); // 08:45
    render(<LessonCode slot={lesson} />);
    expect(h.rpc).not.toHaveBeenCalled();
    clock('2026-12-16T05:51:00Z');
    await act(async () => { await vi.advanceTimersByTimeAsync(30000); });
    expect(h.rpc).toHaveBeenCalled();
    expect(screen.getByText('K7Q-M3X')).toBeInTheDocument();
  });

  it('says the code has expired once the lesson is long over', () => {
    clock('2026-12-16T08:00:00Z'); // 11:00, an hour after the lesson ended
    render(<LessonCode slot={lesson} />);
    expect(screen.getByText('This lesson is over, so its code has expired.')).toBeInTheDocument();
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it('keeps the count of learners up to date', async () => {
    render(<LessonCode slot={lesson} />);
    await flush();
    expect(screen.getByRole('status')).toHaveTextContent('3 of 24');
    h.rpc.mockResolvedValue(code({ joined: 9 }));
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(screen.getByRole('status')).toHaveTextContent('9 of 24');
  });

  it('copies the code without the dash', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<LessonCode slot={lesson} />);
    await flush();
    await act(async () => { screen.getByRole('button', { name: 'Copy code' }).click(); });
    expect(writeText).toHaveBeenCalledWith('K7QM3X');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('shows the database\'s reason when the code cannot be made', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Only the tutor of this lesson can get its code.' } });
    render(<LessonCode slot={lesson} />);
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Only the tutor of this lesson can get its code.');
  });

  it('says when the codes have not been set up in Supabase yet', async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: 'Could not find the function public.issue_session_code(p_slot) in the schema cache' } });
    render(<LessonCode slot={lesson} />);
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('011_lesson_codes.sql');
  });

  it('stops asking when it is taken off the page', async () => {
    const { unmount } = render(<LessonCode slot={lesson} />);
    await flush();
    unmount();
    h.rpc.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(60000); });
    expect(h.rpc).not.toHaveBeenCalled();
  });
});
