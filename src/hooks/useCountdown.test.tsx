import { act, renderHook } from '@testing-library/react';
import { useCountdown } from './useCountdown';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-24T10:00:00Z')); });
afterEach(() => vi.useRealTimers());

describe('useCountdown', () => {
  it('counts down and reports the time left', () => {
    const deadline = Date.now() + 10_000; // fixed once: a new deadline on every render would restart the clock
    const { result } = renderHook(() => useCountdown(deadline));
    expect(result.current).toBe(10_000);
    act(() => { vi.advanceTimersByTime(4000); });
    expect(result.current).toBe(6000);
  });
  it('calls onExpire exactly once, at zero', () => {
    const onExpire = vi.fn();
    const deadline = Date.now() + 3000;
    renderHook(() => useCountdown(deadline, onExpire));
    act(() => { vi.advanceTimersByTime(2750); });
    expect(onExpire).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
  it('stops at zero and never goes negative', () => {
    const deadline = Date.now() + 1000;
    const { result } = renderHook(() => useCountdown(deadline));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current).toBe(0);
  });
  it('does nothing without a deadline', () => {
    const onExpire = vi.fn();
    const { result } = renderHook(() => useCountdown(null, onExpire));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current).toBeNull();
    expect(onExpire).not.toHaveBeenCalled();
  });
  it('restarts when the deadline changes, and can expire again', () => {
    const onExpire = vi.fn();
    const { rerender } = renderHook(({ d }) => useCountdown(d, onExpire), { initialProps: { d: Date.now() + 1000 } });
    act(() => { vi.advanceTimersByTime(1500); });
    rerender({ d: Date.now() + 2000 });
    act(() => { vi.advanceTimersByTime(2500); });
    expect(onExpire).toHaveBeenCalledTimes(2);
  });
});
