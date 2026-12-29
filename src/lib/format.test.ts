import { formatDay } from './format';

describe('formatDay', () => {
  it('writes a date in plain words, in Nairobi time', () => {
    expect(formatDay('2026-12-10T09:00:00Z')).toBe('10 Dec 2026');
  });
  it('moves a late evening in UTC to the next day, as it is in Nairobi', () => {
    expect(formatDay('2026-12-31T22:00:00Z')).toBe('1 Jan 2027');
  });
  it('gives nothing for something that is not a date', () => {
    expect(formatDay('nonsense')).toBe('');
    expect(formatDay('')).toBe('');
  });
});
