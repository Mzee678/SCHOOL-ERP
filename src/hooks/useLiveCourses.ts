import { useCallback, useEffect, useRef, useState } from 'react';
import { describeCodeError } from '../lib/lessonCode';
import { parseLive, type LiveCourse } from '../lib/liveCourse';
import { supabase } from '../lib/supabase';

const EVERY_MS = 30000;

/**
 * The courses running for the signed-in tutor right now. Checks again every 30 seconds, so a course appears by itself
 * when its time comes and goes away when the class ends. The first check also makes the code and notifies the tutor.
 */
export function useLiveCourses() {
  const [courses, setCourses] = useState<LiveCourse[] | null>(null);
  const [error, setError] = useState('');
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('my_live_courses');
    if (!alive.current) return;
    if (e) { setError(describeCodeError(e.message)); setCourses((c) => c ?? []); } else { setCourses(parseLive(data)); setError(''); }
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const t = setInterval(() => void refresh(), EVERY_MS);
    return () => { alive.current = false; clearInterval(t); };
  }, [refresh]);

  /** Ends the class. Returns the reason it failed, or null when it worked. */
  const endClass = useCallback(async (slotId: string): Promise<string | null> => {
    const { error: e } = await supabase.rpc('end_class', { p_slot: slotId });
    if (e) return describeCodeError(e.message);
    await refresh();
    return null;
  }, [refresh]);

  return { courses, error, refresh, endClass };
}
