// The URL and publishable key are meant to be public. Never put the service role key here.
export const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? 'https://qtbzxvmgassoooueaius.supabase.co',
  supabaseKey: import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_ln3tdQcVwLVg81VrB2sk3A_CHhY5GGQ',
  emailDomain: import.meta.env.VITE_EMAIL_DOMAIN ?? 'erp.local',
  accountsFunction: import.meta.env.VITE_ACCOUNTS_FN ?? 'swift-task',
} as const;
