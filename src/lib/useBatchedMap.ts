import { useEffect, useState } from 'react';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from './concurrency';

const PUBLISH_EVERY = 25;

export interface BatchedMap<V> {
  values: ReadonlyMap<string, V>;
  pending: number;
}

const NONE: BatchedMap<unknown> = { values: new Map(), pending: 0 };

interface BatchedState<V> {
  key: string;
  load: ((entry: string) => Promise<V>) | null;
  value: BatchedMap<V>;
}

function carried<V>(
  state: BatchedState<V>,
  load: (entry: string) => Promise<V>,
  entries: readonly string[]
): Map<string, V> {
  if (state.load !== load) return new Map();
  return new Map(
    entries.flatMap((entry) =>
      state.value.values.has(entry) ? [[entry, state.value.values.get(entry) as V] as const] : []
    )
  );
}

export function useBatchedMap<V>(key: string, load: (entry: string) => Promise<V>): BatchedMap<V> {
  const [state, setState] = useState<BatchedState<V>>({
    key: '',
    load: null,
    value: NONE as BatchedMap<V>,
  });

  useEffect(() => {
    if (key === '') return;
    let cancelled = false;
    const entries = key.split(',');
    const values = new Map<string, V>();
    const publish = () => {
      if (cancelled) return;
      setState((previous) => {
        const shown = carried(previous, load, entries);
        for (const [entry, value] of values) shown.set(entry, value);
        return { key, load, value: { values: shown, pending: entries.length - shown.size } };
      });
    };
    void mapWithConcurrencyLimit(entries, ESI_FANOUT_CONCURRENCY, async (entry) => {
      if (cancelled) return;
      values.set(entry, await load(entry));
      if (values.size % PUBLISH_EVERY === 0) publish();
    }).then(publish);
    return () => {
      cancelled = true;
    };
  }, [key, load]);

  if (key === '') return NONE as BatchedMap<V>;
  if (state.key === key && state.load === load) return state.value;
  const entries = key.split(',');
  const shown = carried(state, load, entries);
  return { values: shown, pending: entries.length - shown.size };
}
