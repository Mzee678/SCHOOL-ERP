export interface Row { first: string; second: string; gender: string; grade: string }

/** Problem with a row, or '' when it can be registered. */
export function rowProblem(r: Row): string {
  if (!r.first || !r.second) return 'Both names are needed';
  if (!['male', 'female'].includes(r.gender.toLowerCase())) return 'Gender must be Male or Female';
  const g = Number(r.grade);
  return Number.isInteger(g) && g >= 1 && g <= 13 ? '' : 'Grade must be 1 to 13';
}

/** Lines of "First,Second,Gender,Grade", with or without a heading row. */
export function parseRows(text: string): Row[] | string {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ''))).filter((c) => c.some(Boolean));
  if (/^first/i.test(lines[0]?.[0] ?? '')) {
    const head = lines.shift()!.map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
    if (head.join() !== 'firstname,secondname,gender,grade') return 'Headings must be: First name, Second name, Gender, Grade';
  }
  return lines.map(([first = '', second = '', gender = '', grade = '']) => ({ first, second, gender, grade }));
}

export const fullName = (r: Row) => `${r.first} ${r.second}`.trim();
