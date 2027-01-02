import { supabase } from './supabase';

export interface Filters { q: string; school: string; grade: string; status: string; gender: string; from: string; to: string; sort: string }
export interface Learner { id: string; username: string; display_name: string; is_active: boolean; created_at: string; school_id: string | null; grade_level: number | null }
export const sp = (l: Learner) => l;

const SORTS: Record<string, [string, boolean]> = { az: ['display_name', true], za: ['display_name', false], newest: ['created_at', false], oldest: ['created_at', true] };

/** One database query for the screen and the export, so both always agree. */
export function learnerQuery(f: Filters) {
  let q = supabase.from('learner_directory').select('*', { count: 'exact' });
  for (const word of f.q.replace(/[,()%*\\]/g, ' ').split(/\s+/).filter(Boolean)) q = q.or(`display_name.ilike.%${word}%,username.ilike.%${word}%`);
  if (f.school) q = q.eq('school_id', f.school);
  if (f.grade) q = q.eq('grade_level', Number(f.grade));
  if (f.status) q = q.eq('is_active', f.status === 'active');
  if (f.gender) q = q.eq('gender', f.gender);
  if (f.from) q = q.gte('created_at', `${f.from}T00:00:00+03:00`);
  if (f.to) q = q.lte('created_at', `${f.to}T23:59:59+03:00`);
  if (f.sort === 'grade') return q.order('grade_level', { ascending: true }).order('display_name').order('id');
  if (f.sort === 'school') return q.order('school_name').order('display_name').order('id');
  const [col, ascending] = SORTS[f.sort] ?? SORTS.az!;
  return q.order(col, { ascending }).order('id');
}

// A leading = + - @ would run as a formula in Excel.
const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export const learnersCsv = (rows: Learner[], schools: Map<string, string>) =>
  ['Name,Username,School,Grade,Status,Registered', ...rows.map((l) => [l.display_name, l.username, schools.get(sp(l)?.school_id ?? '') ?? '', String(sp(l)?.grade_level ?? ''), l.is_active ? 'Active' : 'Suspended', l.created_at.slice(0, 10)].map(cell).join(','))].join('\n');
