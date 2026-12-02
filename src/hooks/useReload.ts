import { useCallback, useState } from 'react';

/** A counter to put in useAsync's deps: call the returned function to load the data again. */
export function useReload(): [number, () => void] {
  const [v, set] = useState(0);
  return [v, useCallback(() => set((x) => x + 1), [])];
}
