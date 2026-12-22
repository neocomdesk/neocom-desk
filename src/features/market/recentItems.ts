import { createLocalSetting } from '@/lib/useLocalSetting';

export const MAX_RECENT_ITEMS = 8;

export function addRecentItem(list: readonly number[], typeId: number): number[] {
  return [typeId, ...list.filter((id) => id !== typeId)].slice(0, MAX_RECENT_ITEMS);
}

export const useRecentMarketItems = createLocalSetting<readonly number[]>({
  key: 'marketRecentItems',
  defaultValue: [],
  internal: true,
  parse: (raw) => {
    if (!Array.isArray(raw)) return null;
    const ids = raw.filter((id): id is number => Number.isInteger(id) && (id as number) > 0);
    return [...new Set(ids)].slice(0, MAX_RECENT_ITEMS);
  },
});
