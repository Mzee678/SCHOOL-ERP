import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const EVERY_MS = 30000;

/**
 * The courses a learner can open right now: the ones they have used a code for, in a class that has not ended.
 * Checks again every 30 seconds, so a course disappears by itself after the tutor ends the class.
 * Until the course codes are set up in Supabase this is simply an empty list.
 */
export function useUnlockedCourses() {
  const [ids, setIds] = useState<string[]>([]);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.rpc('my_unlocked_courses');
    if (!alive.current) return;
    setIds(!error && Array.isArray(data) ? data.filter((x): x is string => typeof x === 'string') : []);
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const t = setInterval(() => void refresh(), EVERY_MS);
    return () => { alive.current = false; clearInterval(t); };
  }, [refresh]);

  return { ids, refresh };
}
