export interface School { id: string; name: string; code: string | null; contact_name: string | null; phone: string | null; email: string | null; is_active: boolean; created_at: string | null; learners: number; tutors: number; admins: number; classes: number }

export const validCode = (c: string) => /^[A-Z0-9]{2,8}$/.test(c);
export const cleanCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

/** Juja Preparatory School → JPS. A number is added if the code is taken. */
export function suggestCode(name: string, taken: string[] = []): string {
  const words = name.replace(/['’]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean);
  const base = cleanCode(words.length > 1 ? words.map((w) => w[0]).join('') : (words[0] ?? '').slice(0, 3)).slice(0, 6);
  if (base.length < 2) return '';
  let code = base;
  for (let n = 2; taken.includes(code); n++) code = `${base}${n}`;
  return code;
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 3).map((w) => w[0]!.toUpperCase()).join('');
