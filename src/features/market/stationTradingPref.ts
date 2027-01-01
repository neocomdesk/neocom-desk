import { isFiniteNumber, isRecord } from '@/engine/guards';
import { createLocalSetting } from '@/lib/useLocalSetting';
import { STATION_TRADE_HUB_IDS, type StationTradeHubId } from './stationTradingData';

export interface StationTradingPref {
  hub: StationTradeHubId | null;
  budget: number | null;
}

export const useStationTradingPref = createLocalSetting<StationTradingPref>({
  key: 'stationTradingPref',
  defaultValue: { hub: null, budget: null },
  parse: (raw) => {
    if (!isRecord(raw)) return null;
    const { hub, budget } = raw;
    return {
      hub: STATION_TRADE_HUB_IDS.find((id) => id === hub) ?? null,
      budget: isFiniteNumber(budget) && budget > 0 ? budget : null,
    };
  },
});
