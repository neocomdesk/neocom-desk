import { isFiniteNumber, isRecord } from '@/engine/guards';
import { createLocalSetting } from '@/lib/useLocalSetting';

export interface StationTradingPref {
  budget: number | null;
}

export const useStationTradingPref = createLocalSetting<StationTradingPref>({
  key: 'stationTradingPref',
  defaultValue: { budget: null },
  parse: (raw) => {
    if (!isRecord(raw)) return null;
    const { budget } = raw;
    return { budget: isFiniteNumber(budget) && budget > 0 ? budget : null };
  },
});
