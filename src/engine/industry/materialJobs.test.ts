import { expect, it } from 'vitest';
import { materialJobs, type MaterialJob } from './materialJobs';
import { groupStockClaims } from './groupStockClaims';
import { pendingUnits, takeEveryOffer } from './ownedStockOffer';
import type { OwnedStockScope } from './ownedStock';

const job: MaterialJob = {
  characterId: 1,
  outputLocationId: 9,
  runs: 3,
  unitsPerRun: 4,
  productTypeId: 34,
  activityId: 1,
  endDate: '',
};
const scope: OwnedStockScope = {
  mode: 'selected',
  locations: [{ characterId: 1, locationId: 9, locationType: 'station' }],
};
it('offers manufacturing and reaction units only, without changing assets', () => {
  const jobs = materialJobs(
    [1, 11, 3, 4, 5, 8].map((activityId) => ({ ...job, activityId })),
    [34]
  );
  expect(takeEveryOffer([{ typeID: 34, quantity: 30 }], () => undefined, jobs.units)).toEqual([
    { typeID: 34, from: undefined, to: 24 },
  ]);
});
it('matches character and whole output location and reports other deliveries', () => {
  const rows = [job, { ...job, characterId: 2 }, { ...job, outputLocationId: 10 }];
  const jobs = materialJobs(rows, [34], scope);
  expect(jobs.units(34)).toBe(12);
  expect(jobs.elsewhere).toBe(2);
  expect(
    materialJobs(rows, [34], { mode: 'selected', locations: [], containers: [9] }).elsewhere
  ).toBe(3);
});
it('protects job units claimed by earlier members within overlapping scopes', () => {
  const a = { id: 'a', name: 'A', materialSourcing: { 34: { ownedQuantity: 7 } } };
  const b = {
    id: 'b',
    name: 'B',
    ownedStockScope: scope,
    materialSourcing: { 34: { ownedQuantity: 5 } },
  };
  const stock = new Map();
  const jobs = materialJobs([job], [34], scope);
  expect(groupStockClaims(b, [a, b], stock, jobs.units)(34)).toMatchObject({
    free: 5,
    overClaim: 0,
  });
  expect(
    groupStockClaims(
      b,
      [{ ...a, ownedStockScope: { mode: 'selected', locations: [] } }, b],
      stock,
      jobs.units
    )(34)
  ).toBeNull();
  expect(stock.size).toBe(0);
});
it('takes units the group already plans to build off the job output', () => {
  const planned = new Map([[34, 5]]);
  expect(materialJobs([job], [34], undefined, planned).units(34)).toBe(7);
  const all = materialJobs([job], [34], undefined, new Map([[34, 50]]));
  expect(all.units(34)).toBe(0);
  expect(all.available).toBe(false);
});
it('counts how much of an offer is still in jobs', () => {
  const jobs = materialJobs([job], [34]);
  const available = () => 20;
  expect(pendingUnits([{ typeID: 34, to: 8 }], available, jobs.units)).toBe(0);
  expect(pendingUnits([{ typeID: 34, to: 15 }], available, jobs.units)).toBe(7);
});
