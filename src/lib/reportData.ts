import { buildClassReports, type AttendanceStatus, type ClassReport } from './reports';
import { supabase } from './supabase';

/** Loads the class report for the whole platform, or for one school when `schoolId` is given. */
export async function loadClassReports(schoolId?: string): Promise<ClassReport[]> {
  let classes = supabase.from('classes').select('id,name,profiles!classes_tutor_id_fkey(display_name),class_memberships(student_id)');
  if (schoolId) classes = classes.eq('school_id', schoolId);
  const [cl, as, su, at, qz, qa] = await Promise.all([
    classes,
    supabase.from('assignments').select('id,class_id'),
    supabase.from('submissions').select('assignment_id,grade'),
    supabase.from('attendance').select('class_id,status'),
    supabase.from('quizzes').select('id,class_id'),
    supabase.from('quiz_attempts').select('quiz_id,score'),
  ]);
  const failed = [cl, as, su, at, qz, qa].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);
  return buildClassReports({
    classes: ((cl.data ?? []) as unknown as { id: string; name: string; profiles: { display_name: string } | null; class_memberships: unknown[] }[])
      .map((c) => ({ id: c.id, name: c.name, tutor: c.profiles?.display_name ?? '', learners: c.class_memberships.length })),
    assignments: (as.data ?? []) as { id: string; class_id: string }[],
    submissions: (su.data ?? []) as { assignment_id: string; grade: number | null }[],
    attendance: (at.data ?? []) as { class_id: string; status: AttendanceStatus }[],
    quizzes: (qz.data ?? []) as { id: string; class_id: string }[],
    attempts: (qa.data ?? []) as { quiz_id: string; score: number }[],
  });
}
