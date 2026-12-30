import { describe, expect, it } from 'vitest';
import type { JumpsAwayResult } from '@/engine/clone/jumpsAway';
import type { SearchHit } from './assetBrowseModel';
import { sortSearchHits } from './searchHitSort';

const hit = (name: string, stationId: number | null, more: Partial<SearchHit> = {}): SearchHit => ({
  asset: {
    item_id: 1,
    type_id: 34,
    quantity: 1,
    location_id: stationId ?? 0,
    location_type: 'station',
    location_flag: 'Hangar',
    is_singleton: false,
  },
  name,
  value: 0,
  contentsValue: 0,
  stationId,
  trail: [],
  ownerName: undefined,
  unitVolume: undefined,
  ...more,
});

const JUMPS: Record<number, JumpsAwayResult> = {
  1: { kind: 'known', jumps: 9 },
  2: { kind: 'known', jumps: 0 },
  3: { kind: 'unknown', reason: 'noRoute' } as JumpsAwayResult,
};
const placeOf = (stationId: number) => ({ security: null, jumps: JUMPS[stationId] });
const names = (hits: SearchHit[]) => hits.map((entry) => entry.gameName ?? entry.name);

describe('sortSearchHits', () => {
  const hits = [
    hit('Far', 1),
    hit('Lost', null),
    hit('No route', 3),
    hit('Zero', 2),
    hit('Here', 2),
  ];

  it('puts the nearest first, ties by name, and unknown jumps last', () => {
    expect(names(sortSearchHits(hits, { columnId: 'jumps', direction: 'asc' }, placeOf))).toEqual([
      'Here',
      'Zero',
      'Far',
      'Lost',
      'No route',
    ]);
  });

  it('keeps unknown jumps last when the farthest come first', () => {
    expect(names(sortSearchHits(hits, { columnId: 'jumps', direction: 'desc' }, placeOf))).toEqual([
      'Far',
      'Here',
      'Zero',
      'Lost',
      'No route',
    ]);
  });

  it('sorts a renamed ship by the name it was given', () => {
    const ships = [hit('Drake', 1, { gameName: 'Zulu' }), hit('Hurricane', 1)];
    expect(names(sortSearchHits(ships, { columnId: 'name', direction: 'asc' }, placeOf))).toEqual([
      'Hurricane',
      'Zulu',
    ]);
  });
});
