import { supabase } from './supabase';
import { normalizeCode } from './classCode';
import { config } from './config';
import type { CreatedAccount, NewPerson } from './accounts';

export async function joinClass(code: string): Promise<{ classId: string; name: string }> {
  const { data, error } = await supabase.rpc('join_class', { p_code: normalizeCode(code) });
  if (error) throw new Error(error.message);
  return { classId: data.class_id as string, name: data.name as string };
}

/** Account creation and password resets need a secret key, so they run in a Supabase Edge Function. */
async function callAccounts<T>(body: Record<string, unknown>): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${config.supabaseUrl}/functions/v1/${config.accountsFunction}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}`, apikey: config.supabaseKey },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({ error: 'The account service did not answer. Is the function deployed?' }))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? 'Request failed');
  return json;
}

export const createAccounts = async (role: string, schoolId: string | null, people: NewPerson[]): Promise<CreatedAccount[]> =>
  (await callAccounts<{ results: CreatedAccount[] }>({ action: 'create', role, school_id: schoolId, people })).results;

export const resetPassword = async (userId: string): Promise<string> =>
  (await callAccounts<{ password: string }>({ action: 'reset', user_id: userId })).password;

/** Starts the clock for a timed quiz (CAT) or assignment. Asking again while it runs resumes the same clock. */
export async function startTimed(kind: 'quiz' | 'assignment', itemId: string): Promise<{ endsAt: string; serverNow: string }> {
  const { data, error } = await supabase.rpc('start_timed', { p_kind: kind, p_item: itemId });
  if (error) throw new Error(error.message);
  return { endsAt: data.ends_at as string, serverNow: data.server_now as string };
}
