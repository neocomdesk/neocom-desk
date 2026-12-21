import { describe, expect, it } from 'vitest';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import { stockWhereRows, type StockWherePlace } from './stockWhereRows';

function placement(locationId: number, quantity: number, characterId = 1): OwnedStockPlacement {
  return { characterId, locationId, locationType: 'station', quantity };
}

const places: Record<number, StockWherePlace> = {
  10: { label: 'Jita IV', systemId: 100, security: 0.9, jumps: { kind: 'value', count: 3 } },
  20: { label: 'Amarr VIII', systemId: 200, security: 1, jumps: { kind: 'value', count: 12 } },
  30: {
    label: 'Lost Keepstar',
    systemId: null,
    security: null,
    jumps: { kind: 'value', count: null },
  },
  40: { label: 'Dodixie IX', systemId: 300, security: 0.9, jumps: { kind: 'value', count: 3 } },
};
const rows = (p: OwnedStockPlacement[]) => stockWhereRows(p, (held) => places[held[0].locationId]);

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

  it('merges one location held by several characters and resolves it once', () => {
    const seen: number[] = [];
    const result = stockWhereRows([placement(10, 4, 1), placement(10, 6, 2)], (held) => {
      seen.push(held.length);
      return places[10];
    });
    expect(seen).toEqual([2]);
    expect(result).toEqual([{ locationId: 10, ...places[10], quantity: 10 }]);
  });

  it('keeps an unresolved location with no system', () => {
    expect(rows([placement(30, 2)])[0]).toMatchObject({
      systemId: null,
      jumps: { kind: 'value', count: null },
      quantity: 2,
    });
  });
});
