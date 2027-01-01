import { learnersCsv } from './directory';

it('exports learners and disarms spreadsheet formulas', () => {
  const csv = learnersCsv([{ id: '1', username: 'u1', display_name: '=HACK()', is_active: true, created_at: '2026-12-01T10:00:00Z', student_profiles: { grade_level: 6, school_id: 's' } }], new Map([['s', 'Juja']]));
  expect(csv.split('\n')[1]).toBe(`"'=HACK()","u1","Juja","6","Active","2026-12-01"`);
});
