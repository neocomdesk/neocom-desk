import { useRef } from 'react';

export function useDisabledEdits(onDisabledChange: (ids: number[]) => void) {
  const picked = useRef<number[] | null>(null);
  return {
    change: (ids: number[]) => {
      picked.current = ids;
      onDisabledChange(ids);
    },
    keepOnClose: () => {
      if (picked.current) onDisabledChange(picked.current);
      picked.current = null;
    },
  };
}
