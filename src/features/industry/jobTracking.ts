import { isLiveJob, listRecordId } from './jobRecording';
import { db, type BuildPlanRecord, type JobRecord } from '@/db';
import {
  availableAfter,
  materialsUsed,
  raiseToTargets,
  withList,
} from '@/engine/industry/jobRecords';
import { scheduleSync } from '@/sync';
import { patchBuildPlans } from './buildPlanStore';
import { useBuildGroups, withGroupOwnedStock } from './buildGroups';

const TRACKING_SINCE_KEY = 'industry.jobTrackingSince';

export async function jobTrackingSince(now: number): Promise<number> {
  return db.transaction('rw', db.settings, async () => {
    const stored = await db.settings.get(TRACKING_SINCE_KEY);
    if (typeof stored?.value === 'number') return stored.value;
    await db.settings.put({ key: TRACKING_SINCE_KEY, value: now });
    return now;
  });
}

async function addListToHave(plan: BuildPlanRecord, list: JobRecord): Promise<void> {
  const groups = useBuildGroups.getState();
  const group = groups.value[plan.characterId]?.find((g) => g.id === list.groupId);
  if (group) {
    const stock = raiseToTargets(group.ownedStock, list);
    await groups.setValue(withGroupOwnedStock(groups.value, plan.characterId, group.id, stock));
    return;
  }
  await patchBuildPlans([plan.id], (current) => ({
    materialSourcing: withList(current.materialSourcing, list),
  }));
}

export async function saveJobRecord(plan: BuildPlanRecord, record: JobRecord): Promise<void> {
  const claimed = await db.transaction('rw', db.jobRecords, async () => {
    if (await db.jobRecords.get(record.id)) return null;
    await db.jobRecords.add(record);
    const list = await db.jobRecords.get(listRecordId(plan.id));
    if (!list || list.cleared || list.applied || record.startedAt < list.startedAt) return {};
    await db.jobRecords.put({ ...list, applied: true, updatedAt: Date.now() });
    return { list };
  });
  if (!claimed) return;
  if (claimed.list) await addListToHave(plan, claimed.list);
  scheduleSync(record.characterId, { collections: ['jobRecords'] });
}

function syncRecords(characterIds: readonly number[]): void {
  for (const characterId of new Set(characterIds)) {
    scheduleSync(characterId, { collections: ['jobRecords'] });
  }
}

export async function saveShoppingList(
  rows: readonly { plan: BuildPlanRecord; runs: number; materials: JobRecord['materials'] }[],
  groupId: string | undefined
): Promise<void> {
  const at = Date.now();
  await db.jobRecords.bulkPut(
    rows.map(({ plan, runs, materials }) => ({
      id: listRecordId(plan.id),
      characterId: plan.characterId,
      buildPlanId: plan.id,
      kind: 'list' as const,
      runs,
      startedAt: at,
      endsAt: at,
      materials,
      ...(groupId ? { groupId } : {}),
      updatedAt: at,
    }))
  );
  syncRecords(rows.map((row) => row.plan.characterId));
}

async function setHave(
  plans: readonly BuildPlanRecord[],
  groupId: string | undefined,
  stock: ReadonlyMap<number, number>
): Promise<() => Promise<void>> {
  const groups = useBuildGroups.getState();
  const characterId = plans[0]!.characterId;
  const group = groups.value[characterId]?.find((g) => g.id === groupId);
  if (group) {
    const next = { ...group.ownedStock };
    for (const [typeID, quantity] of stock) next[typeID] = quantity;
    await groups.setValue(withGroupOwnedStock(groups.value, characterId, group.id, next));
    return () =>
      useBuildGroups
        .getState()
        .setValue(
          withGroupOwnedStock(
            useBuildGroups.getState().value,
            characterId,
            group.id,
            group.ownedStock ?? {}
          )
        );
  }
  const ids = plans.map((plan) => plan.id);
  const before = new Map(plans.map((plan) => [plan.id, plan.materialSourcing]));
  await patchBuildPlans(ids, (plan) => {
    const sourcing = { ...plan.materialSourcing };
    for (const [typeID, quantity] of stock) {
      if (sourcing[typeID]?.ownedQuantity === undefined) continue;
      sourcing[typeID] = { ...sourcing[typeID], ownedQuantity: quantity };
    }
    return { materialSourcing: sourcing };
  });
  return () => patchBuildPlans(ids, (plan) => ({ materialSourcing: before.get(plan.id) }));
}

export async function clearProgress(
  plans: readonly BuildPlanRecord[],
  records: readonly JobRecord[],
  have: ReadonlyMap<number, number>,
  groupId: string | undefined
): Promise<() => Promise<void>> {
  const used = materialsUsed(records.filter(isLiveJob));
  const left = availableAfter(have, used);
  const stock = new Map(
    [...used.keys()].filter((id) => have.has(id)).map((id) => [id, left.get(id) ?? 0])
  );
  const restoreHave = stock.size > 0 ? await setHave(plans, groupId, stock) : null;
  const at = Date.now();
  await db.jobRecords.bulkPut(
    records.map((record) => ({ ...record, cleared: true, updatedAt: at }))
  );
  syncRecords(records.map((record) => record.characterId));
  return async () => {
    const undoneAt = Date.now();
    await db.jobRecords.bulkPut(records.map((record) => ({ ...record, updatedAt: undoneAt })));
    await restoreHave?.();
    syncRecords(records.map((record) => record.characterId));
  };
}
