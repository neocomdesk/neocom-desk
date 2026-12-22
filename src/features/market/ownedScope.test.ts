import { describe, expect, it } from 'vitest';
import { TRADE_HUBS } from '@/market/hubs';
import { DEFAULT_APPRAISAL_OWNED_PREF, parseAppraisalOwnedPref } from './appraisalOwnedPref';
import {
  UNKNOWN_SYSTEM_ID,
  countOwned,
  ownedScopeLabel,
  ownedSelection,
  toggleIds,
} from './ownedScope';

const jita = TRADE_HUBS[0];
const placeSystems = new Map([
  [jita.stationId, jita.systemId],
  [1_000_000_000_001, 30002187],
  [99, UNKNOWN_SYSTEM_ID],
]);

describe('parseAppraisalOwnedPref', () => {
  it('reads an old "any location" choice as every system', () => {
    expect(
      parseAppraisalOwnedPref({ enabled: true, everywhere: true, stationId: null })?.systems
    ).toBe('all');
  });

  it('keeps an old station choice until systems are picked', () => {
    expect(parseAppraisalOwnedPref({ enabled: true, stationId: 99 })).toMatchObject({
      systems: null,
      stationId: 99,
    });
  });

  it('keeps a stored system pick', () => {
    expect(parseAppraisalOwnedPref({ enabled: null, systems: [1, 2] })?.systems).toEqual([1, 2]);
  });
});

describe('ownedSelection', () => {
  it('defaults to the system of the Appraisal hub', () => {
    expect(
      ownedSelection(DEFAULT_APPRAISAL_OWNED_PREF, placeSystems, TRADE_HUBS[1].stationId)
    ).toEqual(new Set([TRADE_HUBS[1].systemId]));
  });

  it('follows an old station choice to its system', () => {
    const pref = { ...DEFAULT_APPRAISAL_OWNED_PREF, stationId: 1_000_000_000_001 };
    expect(ownedSelection(pref, placeSystems, jita.stationId)).toEqual(new Set([30002187]));
  });

  it('uses the picked systems over an old station', () => {
    const pref = { ...DEFAULT_APPRAISAL_OWNED_PREF, stationId: 99, systems: [jita.systemId] };
    expect(ownedSelection(pref, placeSystems, jita.stationId)).toEqual(new Set([jita.systemId]));
  });
});

describe('countOwned', () => {
  const at = (item_id: number, location_id: number) => ({
    item_id,
    type_id: 34,
    quantity: item_id,
    location_id,
    location_type: 'station' as const,
    location_flag: 'Hangar',
    is_singleton: false,
  });

  it('counts only what sits in the chosen systems', () => {
    const locations = {
      lists: [[at(1, jita.stationId), at(2, 99)]],
      placeSystems,
      systems: [],
      unavailable: [],
    };
    expect(countOwned(locations, new Set([UNKNOWN_SYSTEM_ID]), false).get(34)).toBe(2);
    expect(countOwned(locations, 'all', false).get(34)).toBe(3);
  });
});

describe('an old pick of a place that holds nothing now', () => {
  it('counts nothing rather than the unknown locations', () => {
    const pref = { ...DEFAULT_APPRAISAL_OWNED_PREF, stationId: 12345 };
    const pick = ownedSelection(pref, placeSystems, jita.stationId);
    expect(pick).not.toBe('all');
    expect(pick).not.toContain(UNKNOWN_SYSTEM_ID);
    expect(ownedScopeLabel(pick, [], (key) => key)).toBe('market.appraisal.ownedSystems.count');
  });
});

describe('ownedScopeLabel', () => {
  const t = (key: string) => key;
  const systems = [{ id: 2187, name: 'Amarr', regionName: 'Domain' }];

  it('names the one listed system when an emptied one is also picked', () => {
    expect(ownedScopeLabel(new Set([jita.systemId, 2187]), systems, t)).toBe('Amarr');
  });

  it('still names a lone hub that holds nothing', () => {
    expect(ownedScopeLabel(new Set([jita.systemId]), systems, t)).toBe('Jita');
  });

  it('says none for an old place that holds nothing', () => {
    expect(ownedScopeLabel(new Set([-1]), systems, t)).toBe('market.appraisal.ownedSystems.none');
  });
});

describe('toggleIds', () => {
  const available = [1, 2, 3];

  it('unticks one system out of all', () => {
    expect(toggleIds(available, 'all', [2])).toEqual([1, 3]);
  });

  it('keeps an explicit list when every system is ticked', () => {
    expect(toggleIds(available, new Set([1]), [2, 3])).toEqual([1, 2, 3]);
  });

  it('unticks a whole region that is already fully ticked', () => {
    expect(toggleIds(available, new Set([1, 2, 3]), [1, 2])).toEqual([3]);
  });

  it('keeps a picked system whose assets are not loaded', () => {
    expect(toggleIds(available, new Set([9]), [1])).toEqual([9, 1]);
  });
});
