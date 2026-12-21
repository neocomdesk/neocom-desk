import { describe, expect, it } from 'vitest';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import { stockWhereRows } from './stockWhere';

function placement(
  locationId: number,
  quantity: number,
  characterId = 1,
  locationType: OwnedStockPlacement['locationType'] = 'station'
): OwnedStockPlacement {
  return { characterId, locationId, locationType, quantity };
}

const places: Record<number, { label: string; systemId: number | null }> = {
  10: { label: 'Jita IV', systemId: 100 },
  20: { label: 'Amarr VIII', systemId: 200 },
  30: { label: 'Lost Keepstar', systemId: null },
  40: { label: 'Dodixie IX', systemId: 300 },
};
const jumps = new Map([
  [100, 3],
  [200, 12],
  [300, 3],
]);
const rows = (p: OwnedStockPlacement[]) =>
  stockWhereRows(
    p,
    (x) => places[x.locationId],
    (systemId) => jumps.get(systemId) ?? null
  );

describe('stockWhereRows', () => {
  it('sorts by jumps, then name, with unknown distances last', () => {
    const result = rows([placement(20, 1), placement(30, 1), placement(40, 1), placement(10, 1)]);
    expect(result.map((r) => r.label)).toEqual([
      'Dodixie IX',
      'Jita IV',
      'Amarr VIII',
      'Lost Keepstar',
    ]);
  });

  it('merges one location held by several characters', () => {
    const result = rows([placement(10, 4, 1), placement(10, 6, 2)]);
    expect(result).toEqual([
      { locationId: 10, label: 'Jita IV', systemId: 100, jumps: 3, quantity: 10 },
    ]);
  });

  it('keeps an unresolved location with no system', () => {
    expect(rows([placement(30, 2)])[0]).toMatchObject({ systemId: null, jumps: null, quantity: 2 });
  });
});
