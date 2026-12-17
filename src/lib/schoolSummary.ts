/** Small pure helpers for the school page, kept apart from the screen so they can be tested on their own. */

export interface Person {
  id: string;
  username: string;
  display_name: string;
  role: string;
  is_active: boolean;
  grade: number | null;
}

/** Case-insensitive match on name or username. An empty search matches everyone. */
export function matchPerson(query: string, p: Pick<Person, 'display_name' | 'username'>): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = `${p.display_name} ${p.username}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/**
 * Finds the person a school membership row points to. The usual column names are tried first, then any
 * other text column that holds a known account id, so this keeps working whatever the column is called.
 */
export function memberProfile(row: Record<string, unknown>, byId: Map<string, Person>): Person | null {
  for (const key of ['user_id', 'profile_id', 'member_id', 'person_id']) {
    const v = row[key];
    if (typeof v === 'string' && byId.has(v)) return byId.get(v) ?? null;
  }
  for (const [key, v] of Object.entries(row)) {
    if (key === 'school_id') continue;
    if (typeof v === 'string' && byId.has(v)) return byId.get(v) ?? null;
  }
  return null;
}

/** Plain-language things the platform administrator should sort out for one school. */
export function attentionFor(s: { admins: number; tutors: number; learners: number; classes: number; emptyClasses: number }): string[] {
  const out: string[] = [];
  if (s.admins === 0) out.push('No school administrator yet. Create one so the school can look after its own people.');
  if (s.tutors === 0) out.push('No tutors yet. Add a tutor before creating classes.');
  if (s.classes === 0) out.push('No classes yet.');
  else if (s.emptyClasses > 0) out.push(`${s.emptyClasses} ${s.emptyClasses === 1 ? 'class has' : 'classes have'} no learners yet.`);
  if (s.learners === 0) out.push('No learners yet.');
  return out;
}
