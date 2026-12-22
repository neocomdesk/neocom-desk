export function keepUnchanged<K, V>(
  previous: ReadonlyMap<K, V>,
  next: ReadonlyMap<K, V>
): Map<K, V> {
  return new Map(
    [...next].map(([key, value]) => {
      const before = previous.get(key);
      return [key, JSON.stringify(before) === JSON.stringify(value) ? before! : value];
    })
  );
}
