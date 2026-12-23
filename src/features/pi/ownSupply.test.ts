import { describe, expect, it } from 'vitest';
import { HOUR_MS } from '@/lib/age';
import { mapOwnership, mapPageColonies } from './map/mapPageView';
import { adviceBase } from './planAdvice/base';
import { factoryRoom } from './planAdvice/factoryRoom';
import { madePerDay, ownSupply, suppliedTo } from './ownSupply';
import { runningSetup } from './plan/runningSetup';
import {
  AQUEOUS,
  BASE_METALS,
  COOLANT,
  ELECTROLYTES,
  GAS,
  HOST,
  NOW,
  WATER,
  gas,
  host,
  pi,
  planInput,
} from './plan/planFixture.testutil';

function partlyStopped() {
  const input = planInput([host({ extracts: [AQUEOUS, BASE_METALS] }), gas()]);
  const extractor = input.snapshot.details
    .get(HOST)!
    .pins.find((pin) => pin.extractor_details?.product_type_id === AQUEOUS)!;
  extractor.expiry_time = new Date(NOW - HOUR_MS).toISOString();
  return input;
}

describe('ownSupply', () => {
  it('counts nothing today for a P1 whose raw has stopped, on Plan as on the Map', () => {
    const input = partlyStopped();
    const { snapshot } = input;
    const plan = runningSetup(adviceBase(input).built, snapshot.details, pi, NOW);
    const map = mapOwnership(mapPageColonies(snapshot), pi, NOW);
    expect(madePerDay(plan.todayPerDay, WATER)).toBe(0);
    for (const typeId of [WATER, COOLANT, ELECTROLYTES]) {
      expect(madePerDay(plan.todayPerDay, typeId)).toBeCloseTo(map.saleablePerDay(typeId), 6);
      expect(madePerDay(plan.restartedPerDay, typeId)).toBeCloseTo(map.restartedPerDay(typeId), 6);
    }
  });

  it('gives a new factory the inputs the restarted colonies leave over', () => {
    const input = partlyStopped();
    const { supply, restartedSupply } = adviceBase(input);
    const { left } = ownSupply(supply, 'restarted', pi, NOW);
    expect(restartedSupply.left).toEqual(left);
    for (const colony of factoryRoom(input).colonies) {
      expect(colony.exportablePerHour).toEqual(left.get(colony.planetId));
    }
  });

  it('supplies a planet with what is sent to it and what other planets have spare', () => {
    const { restartedSupply } = adviceBase(planInput());
    expect(suppliedTo(HOST, restartedSupply).get(ELECTROLYTES)).toBeCloseTo(80, 6);
    expect(suppliedTo(GAS, restartedSupply).get(ELECTROLYTES)).toBeUndefined();
  });
});
