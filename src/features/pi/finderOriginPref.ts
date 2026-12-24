import { createLocalSetting } from '@/lib/useLocalSetting';

export type FinderOriginPick = 'current' | number;

export const useFinderOriginPicks = createLocalSetting<Record<string, FinderOriginPick>>({
  key: 'piFinderOrigin',
  defaultValue: {},
  parse: (raw) => {
    if (typeof raw !== 'object' || raw === null) return null;
    return Object.fromEntries(
      Object.entries(raw).filter(
        ([, pick]) => pick === 'current' || (Number.isInteger(pick) && pick > 0)
      )
    );
  },
});
