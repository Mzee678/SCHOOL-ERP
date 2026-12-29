import { activeShare, growthSeries, latestActivity } from './adminStats';

describe('growthSeries', () => {
  const now = new Date('2026-12-18T09:00:00Z');
  it('covers the last twelve months, ending with this one', () => {
    const s = growthSeries([], now);
    expect(s).toHaveLength(12);
    expect(s[0]).toMatchObject({ key: '2026-01', label: 'Jan' });
    expect(s[11]).toMatchObject({ key: '2026-12', label: 'Dec' });
  });
  it('counts new registrations per month and a running total', () => {
    const s = growthSeries(['2026-10-05T10:00:00Z', '2026-10-20T10:00:00Z', '2026-12-01T10:00:00Z'], now);
    expect(s.find((p) => p.key === '2026-10')).toMatchObject({ added: 2, total: 2 });
    expect(s.find((p) => p.key === '2026-11')).toMatchObject({ added: 0, total: 2 });
    expect(s.find((p) => p.key === '2026-12')).toMatchObject({ added: 1, total: 3 });
  });
  it('keeps people registered before the first month in the running total', () => {
    const s = growthSeries(['2024-03-01T10:00:00Z', '2025-06-01T10:00:00Z'], now);
    expect(s[0]).toMatchObject({ added: 0, total: 2 });
    expect(s[11].total).toBe(2);
  });
  it('crosses a year boundary', () => {
    const s = growthSeries([], new Date('2027-02-10T09:00:00Z'));
    expect(s.map((p) => p.key).slice(0, 3)).toEqual(['2026-03', '2026-04', '2026-05']);
    expect(s[11].key).toBe('2027-02');
  });
  it('uses Nairobi time for the month, so a late night in December can already be January', () => {
    const s = growthSeries(['2026-12-31T22:00:00Z'], new Date('2027-01-15T09:00:00Z'));
    expect(s.find((p) => p.key === '2027-01')?.added).toBe(1);
    expect(s.find((p) => p.key === '2026-12')?.added).toBe(0);
  });
  it('ignores dates that are not dates', () => {
    expect(growthSeries(['nonsense', ''], now)[11].total).toBe(0);
  });
});

describe('activeShare', () => {
  it('is a whole percentage', () => {
    expect(activeShare(3, 1)).toBe(75);
    expect(activeShare(1, 2)).toBe(33);
    expect(activeShare(5, 0)).toBe(100);
  });
  it('is zero when there are no accounts', () => expect(activeShare(0, 0)).toBe(0));
});

describe('latestActivity', () => {
  const item = (id: string, when: string) => ({ id, when, text: id, kind: 'account' as const });
  it('puts the newest first and respects the limit', () => {
    const r = latestActivity([item('a', '2026-12-01T10:00:00Z'), item('c', '2026-12-03T10:00:00Z'), item('b', '2026-12-02T10:00:00Z')], 2);
    expect(r.map((i) => i.id)).toEqual(['c', 'b']);
  });
  it('drops items without a usable date', () => {
    expect(latestActivity([item('a', 'nope'), item('b', '2026-12-02T10:00:00Z')]).map((i) => i.id)).toEqual(['b']);
  });
});
