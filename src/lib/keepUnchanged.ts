export function keepUnchanged<K, V>(previous: Map<K, V>, next: ReadonlyMap<K, V>): Map<K, V> {
  let same = previous.size === next.size;
  const merged = new Map(
    [...next].map(([key, value]) => {
      const before = previous.get(key);
      const kept = JSON.stringify(before) === JSON.stringify(value) ? before! : value;
      same &&= kept === before;
      return [key, kept];
    })
  );
  return same ? previous : merged;
}
