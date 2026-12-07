import { describeLimit, formatDueIn, formatRemaining, localDeadline, urgency } from './timer';

describe('formatRemaining', () => {
  it.each([[0, '0:00'], [1000, '0:01'], [59_000, '0:59'], [60_000, '1:00'], [307_000, '5:07'], [3_599_000, '59:59'], [3_600_000, '1:00:00'], [3_907_000, '1:05:07']])('%i ms is %s', (ms, text) => expect(formatRemaining(ms)).toBe(text));
  it('rounds partial seconds up so the clock never shows 0:00 early', () => expect(formatRemaining(1)).toBe('0:01'));
  it('never goes negative', () => expect(formatRemaining(-5000)).toBe('0:00'));
});

describe('urgency', () => {
  it('is calm above five minutes, a warning from five minutes, urgent from one minute', () => {
    expect(urgency(10 * 60_000)).toBe('calm');
    expect(urgency(5 * 60_000 + 1)).toBe('calm');
    expect(urgency(5 * 60_000)).toBe('warning');
    expect(urgency(61_000)).toBe('warning');
    expect(urgency(60_000)).toBe('urgent');
    expect(urgency(0)).toBe('urgent');
  });
});

describe('localDeadline', () => {
  it('uses the gap between the server times, not the server clock itself', () => {
    expect(localDeadline('2026-11-24T10:30:00Z', '2026-11-24T10:00:00Z', 1_000_000)).toBe(1_000_000 + 30 * 60_000);
  });
  it('is the same whatever date the device thinks it is', () => {
    const gap = (now: number) => localDeadline('2026-11-24T10:30:00Z', '2026-11-24T10:00:00Z', now) - now;
    expect(gap(0)).toBe(gap(9_999_999_999_999));
  });
  it('handles a session that is already almost over', () => expect(localDeadline('2026-11-24T10:00:05Z', '2026-11-24T10:00:00Z', 0)).toBe(5000));
});

describe('describeLimit', () => {
  it.each([[1, '1 minute'], [30, '30 minutes'], [60, '1 hour'], [90, '1 hour 30 minutes'], [120, '2 hours'], [61, '1 hour 1 minute']])('%i is %s', (m, t) => expect(describeLimit(m)).toBe(t));
});

describe('formatDueIn', () => {
  const min = 60_000, hour = 60 * min, day = 24 * hour;
  it.each([
    [2 * day + 3 * hour, 'Due in 2 days 3 hours'], [day, 'Due in 1 day'], [5 * hour + 10 * min, 'Due in 5 hours 10 minutes'],
    [2 * hour, 'Due in 2 hours'], [45 * min, 'Due in 45 minutes'], [-hour, 'Overdue by 1 hour'], [-3 * day, 'Overdue by 3 days'],
  ])('%i ms is "%s"', (ms, text) => expect(formatDueIn(ms)).toBe(text));
});
