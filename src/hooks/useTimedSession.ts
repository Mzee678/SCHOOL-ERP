import { useCallback, useEffect, useState } from 'react';
import { startTimed } from '../lib/api';
import { localDeadline } from '../lib/timer';

export type SessionState = 'idle' | 'running' | 'ended';

/**
 * Wraps the server clock for a timed quiz or assignment.
 * If a clock was already running (for example after a page reload), it is resumed straight away.
 */
export function useTimedSession(kind: 'quiz' | 'assignment', itemId: string, resume: boolean) {
  const [state, setState] = useState<SessionState>('idle');
  const [deadline, setDeadline] = useState<number | null>(null);
  const [error, setError] = useState('');

  const start = useCallback(async () => {
    setError('');
    try {
      const s = await startTimed(kind, itemId);
      setDeadline(localDeadline(s.endsAt, s.serverNow));
      setState('running');
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    }
  }, [kind, itemId]);

  useEffect(() => {
    if (!resume) return;
    void start().then((ok) => { if (!ok) setState('ended'); });
  }, [resume, start]);

  const finish = useCallback(() => setState('ended'), []);
  return { state, deadline, error, start, finish };
}
