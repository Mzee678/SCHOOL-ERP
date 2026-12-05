import { isPlausibleCode, normalizeCode, prettyCode } from './classCode';

describe('class codes', () => {
  it('normalizes dashes, spaces and case', () => expect(normalizeCode(' k7qm-3xpd ')).toBe('K7QM3XPD'));
  it('formats as XXXX-XXXX', () => expect(prettyCode('K7QM3XPD')).toBe('K7QM-3XPD'));
  it('leaves other lengths alone', () => expect(prettyCode('ABC')).toBe('ABC'));
  it('accepts a real-looking code in any style', () => {
    expect(isPlausibleCode('K7QM-3XPD')).toBe(true);
    expect(isPlausibleCode('k7qm3xpd')).toBe(true);
  });
  it('rejects wrong length and look-alike characters', () => {
    expect(isPlausibleCode('K7QM3XP')).toBe(false);
    expect(isPlausibleCode('K7QM3XPDD')).toBe(false);
    expect(isPlausibleCode('O0I1O0I1')).toBe(false);
  });
});
