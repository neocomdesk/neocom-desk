import { beforeEach, describe, expect, it } from 'vitest';
import { db, type BuildPlanRecord, type JobRecord } from '@/db';
import { clearProgress, saveJobRecord, saveShoppingList } from './jobTracking';

const plan: BuildPlanRecord = {
  id: 'a',
  characterId: 91,
  name: 'a',
  blueprintTypeID: 100,
  runs: 19,
  me: 0,
  te: 0,
  facility: 'npcStation',
  security: 'highsec',
  hubId: 'jita',
  updatedAt: 1,
};

const job = (jobId: number): JobRecord => ({
  id: `job-${jobId}`,
  characterId: 91,
  buildPlanId: 'a',
  kind: 'job',
  jobId,
  runs: 7,
  startedAt: Date.now() + 1000,
  endsAt: Date.now() + 2000,
  materials: [{ typeID: 34, quantity: 700, unitPrice: 5 }],
  updatedAt: 1,
});

const have = async () => (await db.buildPlans.get('a'))?.materialSourcing?.[34]?.ownedQuantity;

beforeEach(async () => {
  await db.jobRecords.clear();
  await db.buildPlans.clear();
  await db.buildPlans.add(plan);
});

describe('saveJobRecord', () => {
  it('adds a copied list to Have once, however many jobs start after it', async () => {
    await saveShoppingList(
      [{ plan, runs: 14, materials: [{ typeID: 34, quantity: 1400, unitPrice: 5, target: 1400 }] }],
      undefined
    );
    await Promise.all([saveJobRecord(plan, job(1)), saveJobRecord(plan, job(2))]);
    expect(await have()).toBe(1400);
  });
});

describe('clearProgress', () => {
  it('takes what the jobs used out of Have, and can be undone', async () => {
    await db.buildPlans.put({ ...plan, materialSourcing: { 34: { ownedQuantity: 1900 } } });
    await db.jobRecords.add(job(1));
    const stored = (await db.buildPlans.get('a'))!;
    const undo = await clearProgress([stored], [job(1)], new Map([[34, 1900]]), undefined);
    expect(await have()).toBe(1200);
    await undo();
    expect(await have()).toBe(1900);
    expect((await db.jobRecords.get('job-1'))?.cleared).toBeUndefined();
  });
});
