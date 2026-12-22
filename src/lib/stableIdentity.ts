import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { shallow } from 'zustand/shallow';

export function useStableCallback<A extends unknown[], R>(
  fn: (...args: A) => R
): (...args: A) => R {
  const latest = useRef(fn);
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}

export function useStableItems<T extends object>(
  items: readonly T[],
  keyOf: (item: T) => number
): T[] {
  const [cache] = useState(() => new Map<number, T>());
  return items.map((item) => {
    const key = keyOf(item);
    const previous = cache.get(key);
    if (previous && shallow(previous, item)) return previous;
    cache.set(key, item);
    return item;
  });
}
