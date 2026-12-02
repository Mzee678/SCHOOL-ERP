import { act, renderHook, waitFor } from '@testing-library/react';
import { useTimedSession } from './useTimedSession';

const h = vi.hoisted(() => ({ startTimed: vi.fn() }));
vi.mock('../lib/api', () => ({ startTimed: h.startTimed }));
beforeEach(() => { h.startTimed.mockReset(); });

describe('useTimedSession', () => {
  it('waits until the learner presses start', () => {
    const { result } = renderHook(() => useTimedSession('quiz', 'q1', false));
    expect(result.current.state).toBe('idle');
    expect(h.startTimed).not.toHaveBeenCalled();
  });
  it('starts the clock and turns the server times into a local deadline', async () => {
    h.startTimed.mockResolvedValue({ endsAt: '2026-11-24T10:30:00Z', serverNow: '2026-11-24T10:00:00Z' });
    const { result } = renderHook(() => useTimedSession('quiz', 'q1', false));
    const before = Date.now();
    await act(async () => { await result.current.start(); });
    expect(h.startTimed).toHaveBeenCalledWith('quiz', 'q1');
    expect(result.current.state).toBe('running');
    expect(result.current.deadline! - before).toBeGreaterThanOrEqual(30 * 60_000);
    expect(result.current.deadline! - before).toBeLessThan(30 * 60_000 + 2000);
  });
  it('keeps the server message when the clock cannot be started', async () => {
    h.startTimed.mockRejectedValue(new Error('No attempts left. Ask your tutor.'));
    const { result } = renderHook(() => useTimedSession('quiz', 'q1', false));
    let ok = true;
    await act(async () => { ok = await result.current.start(); });
    expect(ok).toBe(false);
    expect(result.current.error).toBe('No attempts left. Ask your tutor.');
    expect(result.current.state).toBe('idle');
  });
  it('resumes a clock that was already running, without a button press', async () => {
    h.startTimed.mockResolvedValue({ endsAt: '2026-11-24T10:20:00Z', serverNow: '2026-11-24T10:15:00Z' });
    const { result } = renderHook(() => useTimedSession('assignment', 'a1', true));
    await waitFor(() => expect(result.current.state).toBe('running'));
    expect(result.current.deadline! - Date.now()).toBeLessThanOrEqual(5 * 60_000);
  });
  it('treats a clock that cannot be resumed as ended', async () => {
    h.startTimed.mockRejectedValue(new Error('You have already used your time for this. Ask your tutor.'));
    const { result } = renderHook(() => useTimedSession('assignment', 'a1', true));
    await waitFor(() => expect(result.current.state).toBe('ended'));
  });
  it('can be finished by hand', async () => {
    h.startTimed.mockResolvedValue({ endsAt: '2026-11-24T10:30:00Z', serverNow: '2026-11-24T10:00:00Z' });
    const { result } = renderHook(() => useTimedSession('quiz', 'q1', false));
    await act(async () => { await result.current.start(); });
    act(() => result.current.finish());
    expect(result.current.state).toBe('ended');
  });
});
