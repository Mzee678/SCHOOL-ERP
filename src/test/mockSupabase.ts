export type Call = [method: string, args: unknown[]];

/**
 * A tiny stand-in for the Supabase query builder. Every method returns itself and is recorded;
 * awaiting it gives `result`, or `result(calls)` when a function is passed so tests can answer per query.
 */
export function chain(result: unknown, onCall?: (method: string, args: unknown[]) => void): unknown {
  const calls: Call[] = [];
  const target = function () { /* callable */ };
  const proxy: unknown = new Proxy(target, {
    get: (_t, prop) => {
      if (prop === 'then') {
        return (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
          Promise.resolve(typeof result === 'function' ? (result as (c: Call[]) => unknown)(calls) : result).then(resolve, reject);
      }
      return (...args: unknown[]) => { calls.push([String(prop), args]); onCall?.(String(prop), args); return proxy; };
    },
    apply: () => proxy,
  });
  return proxy;
}
