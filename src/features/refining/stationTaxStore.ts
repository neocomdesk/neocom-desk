import { create } from 'zustand';
import { loadStationTax, type StationTaxRead } from './stationTax';

interface StationTaxState {
  key: string | null;
  read: StationTaxRead | null;
  refresh: (characterId: number | null, pinnedStationId: number) => Promise<void>;
}

export function stationTaxKey(characterId: number | null, pinnedStationId: number): string {
  return `${characterId}:${pinnedStationId}`;
}

let latest = 0;

export const useStationTaxStore = create<StationTaxState>((set) => ({
  key: null,
  read: null,
  refresh: async (characterId, pinnedStationId) => {
    const request = ++latest;
    const read = await loadStationTax(characterId, pinnedStationId).catch((): StationTaxRead => ({
      status: 'failed',
    }));
    if (request === latest) set({ key: stationTaxKey(characterId, pinnedStationId), read });
  },
}));
