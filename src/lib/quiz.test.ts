import { bestScore, collectAnswers, isLate, UNANSWERED } from './quiz';

describe('collectAnswers', () => {
  it('returns one answer per question in order', () => expect(collectAnswers(3, { 0: 1, 1: 0, 2: 2 })).toEqual([1, 0, 2]));
  it('sends -1 for questions left blank', () => expect(collectAnswers(3, { 1: 2 })).toEqual([UNANSWERED, 2, UNANSWERED]));
  it('handles a quiz with no questions', () => expect(collectAnswers(0, {})).toEqual([]));
});

describe('isLate', () => {
  it('is never late without a deadline', () => expect(isLate('2026-11-10T10:00:00Z', null)).toBe(false));
  it('is late after the deadline', () => expect(isLate('2026-11-10T10:00:01Z', '2026-11-10T10:00:00Z')).toBe(true));
  it('is on time at or before the deadline', () => {
    expect(isLate('2026-11-10T10:00:00Z', '2026-11-10T10:00:00Z')).toBe(false);
    expect(isLate('2026-11-09T10:00:00Z', '2026-11-10T10:00:00Z')).toBe(false);
  });
});

describe('bestScore', () => {
  it('picks the highest score', () => expect(bestScore([40, 100, 60])).toBe(100));
  it('is null with no attempts', () => expect(bestScore([])).toBeNull());
});
