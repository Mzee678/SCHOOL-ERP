import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { joinClass } from '../lib/api';
import { friendlyAuthError, usernameToEmail } from '../lib/username';
import type { Profile } from '../types';

type Status = 'loading' | 'signedOut' | 'ready';

interface AuthValue {
  status: Status;
  profile: Profile | null;
  notice: string;
  /** Resolves to an error message, or null on success. */
  signIn: (username: string, password: string, joinCode?: string) => Promise<string | null>;
  /** A one-off message to show after sign-in, for example a class code that did not work. */
  flash: string;
  clearFlash: () => void;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

async function fetchProfile(): Promise<Profile | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from('profiles')
    .select('id,username,role,display_name,is_active,must_change_password')
    .eq('id', user.id)
    .maybeSingle();
  return (data as Profile | null) ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [notice, setNotice] = useState('');
  const [flash, setFlash] = useState('');

  const refresh = useCallback(async () => {
    const p = await fetchProfile();
    if (p && !p.is_active) {
      await supabase.auth.signOut();
      setNotice('This account is not active. Contact your school or tutor.');
      setProfile(null);
      setStatus('signedOut');
      return;
    }
    setProfile(p);
    setStatus(p ? 'ready' : 'signedOut');
  }, []);

  useEffect(() => {
    void refresh();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { setProfile(null); setStatus('signedOut'); }
    });
    return () => data.subscription.unsubscribe();
  }, [refresh]);

  const signIn = useCallback(async (username: string, password: string, joinCode?: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
    if (error) return friendlyAuthError(error.message);
    setNotice('');
    if (joinCode) {
      try { await joinClass(joinCode); setFlash(''); }
      catch (e) { setFlash(`You are signed in, but the class code did not work: ${e instanceof Error ? e.message : String(e)}`); }
    }
    await refresh();
    return null;
  }, [refresh]);
  const clearFlash = useCallback(() => setFlash(''), []);

  const signOut = useCallback(async () => { await supabase.auth.signOut(); }, []);

  const value = useMemo(() => ({ status, profile, notice, flash, clearFlash, signIn, signOut, refresh }), [status, profile, notice, flash, clearFlash, signIn, signOut, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
