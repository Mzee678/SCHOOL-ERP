export interface NewPerson { name: string; grade?: number; gender?: string }
export interface CreatedAccount { name: string; username?: string; password?: string; ok: boolean; error?: string }

/** One learner per line: "Amina Noor, 6". Grade must be 1 to 13. */
export function parseLearnerLines(text: string): { people: NewPerson[] } | { error: string } {
  const people: NewPerson[] = [];
  for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(.+?)[,;\t ]+(\d{1,2})$/);
    const grade = m ? Number(m[2]) : 0;
    if (!m || grade < 1 || grade > 13) return { error: `Line "${line}" needs a name and a grade from 1 to 13, like: Amina Noor, 6` };
    people.push({ name: m[1].replace(/[,;]+$/, '').trim(), grade });
  }
  return people.length ? { people } : { error: 'Type at least one name.' };
}

export function parseNameLines(text: string): { people: NewPerson[] } | { error: string } {
  const people = text.split('\n').map((l) => l.trim()).filter(Boolean).map((name) => ({ name }));
  return people.length ? { people } : { error: 'Type at least one name.' };
}

const q = (v: string) => `"${v.replace(/"/g, '""')}"`;
export const credentialsCsv = (rows: { name: string; username?: string; password?: string }[]): string =>
  ['Name,Username,Password', ...rows.map((r) => [r.name, r.username ?? '', r.password ?? ''].map(q).join(','))].join('\n');
