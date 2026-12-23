import type { SmartItem, SmartSection } from './types';

export function smartGroups<T>(
  entries: readonly T[],
  keyOf: (entry: T) => string | undefined,
  headingOf: (entry: T) => Pick<SmartSection, 'title' | 'characterId'>,
  toItem: (entry: T) => SmartItem
): SmartSection[] {
  const groups = new Map<string | undefined, SmartSection>();
  for (const entry of entries) {
    const key = keyOf(entry);
    const group = groups.get(key) ?? { key: `group:${key ?? ''}`, ...headingOf(entry), items: [] };
    group.items.push(toItem(entry));
    groups.set(key, group);
  }
  const unnamed = groups.get(undefined);
  groups.delete(undefined);
  return unnamed ? [...groups.values(), unnamed] : [...groups.values()];
}
