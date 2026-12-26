import { describe, expect, it } from 'vitest';
import { hullRankOf, killThresholdRank, ownShipRank } from './dscanDanger';
import { concernOf } from './dscanThreats';

describe('hull ranks and the kill threshold', () => {
  it('ranks hulls by size, frigate to capital', () => {
    expect(hullRankOf(25)).toBe(1);
    expect(hullRankOf(420)).toBe(2);
    expect(hullRankOf(26)).toBe(3);
    expect(hullRankOf(419)).toBe(4);
    expect(hullRankOf(27)).toBe(5);
    expect(hullRankOf(485)).toBe(6);
    expect(hullRankOf(9999)).toBeNull();
  });

  it('treats industrial and transport hulls as the most fragile, whatever their size', () => {
    expect(ownShipRank(28)).toBe(1);
    expect(ownShipRank(463)).toBe(1);
    expect(ownShipRank(380)).toBe(1);
    expect(ownShipRank(419)).toBe(4);
    expect(ownShipRank(null)).toBeNull();
  });

  it('a damage ship threatens a hull one size smaller than itself or larger; small hulls fear anything', () => {
    expect(killThresholdRank(4)).toBe(3);
    expect(killThresholdRank(1)).toBe(1);
    expect(killThresholdRank(2)).toBe(1);
    expect(killThresholdRank(5)).toBe(4);
    expect(killThresholdRank(null)).toBe(3);
  });
});

describe('ORE mining hulls', () => {
  it('are no threat, though a Destroyer is a damage group', () => {
    const row = { typeId: 89240, name: '', typeName: 'Pioneer', distanceKm: 10 };
    const infoOf = () => ({ typeId: 89240, groupId: 420, categoryId: 6 });
    expect(concernOf(row, infoOf, 25)).toBeNull();
  });
});
