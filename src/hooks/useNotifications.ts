import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface AppNotification { id: string; title: string; body: string | null; read_at: string | null; created_at: string }

/** Loads the latest notifications and checks again every minute. */
export function useNotifications(uid: string, intervalMs = 60_000) {
  const [items, setItems] = useState<AppNotification[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('id,title,body,read_at,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(20);
    if (!error) setItems((data ?? []) as AppNotification[]);
  }, [uid]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), intervalMs);
    return () => clearInterval(t);
  }, [load, intervalMs]);

  const markAllRead = useCallback(async () => {
    const ids = items.filter((i) => !i.read_at).map((i) => i.id);
    if (ids.length === 0) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from('notifications').update({ read_at: now }).in('id', ids);
    if (!error) setItems((list) => list.map((i) => (i.read_at ? i : { ...i, read_at: now })));
  }, [items]);

  return { items, unread: items.filter((i) => !i.read_at).length, markAllRead };
}
