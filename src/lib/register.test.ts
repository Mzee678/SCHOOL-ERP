import { parseRows, rowProblem } from './register';

it('reads a CSV with headings and flags bad rows', () => {
  const rows = parseRows('First name,Second name,Gender,Grade\nAmina,Noor,Female,6\nJohn,,Male,6');
  if (typeof rows === 'string') throw new Error(rows);
  expect(rows.map(rowProblem)).toEqual(['', 'Both names are needed']);
});
it('rejects wrong headings', () => expect(parseRows('First,Grade\nA,1')).toMatch(/Headings/));
