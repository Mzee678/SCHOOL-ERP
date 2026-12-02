import { useEffect, useState } from 'react';

export interface AsyncState<T> { data: T | null; error: string | null; loading: boolean }

/** Runs an async loader when `deps` change. Ignores answers that arrive after the page has moved on. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [state, setState] = useState<AsyncState<T>>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    load().then(
      (data) => { if (alive) setState({ data, error: null, loading: false }); },
      (e: unknown) => { if (alive) setState({ data: null, error: e instanceof Error ? e.message : String(e), loading: false }); },
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
