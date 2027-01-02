import { db, type BuildPlanRecord, type JobRecord } from '@/db';
import { withList } from '@/engine/industry/jobRecords';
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
    const stock = { ...group.ownedStock };
    for (const { typeID, quantity } of list.materials) {
      stock[typeID] = (stock[typeID] ?? 0) + quantity;
    }
    await groups.setValue(withGroupOwnedStock(groups.value, plan.characterId, group.id, stock));
    return;
  }
  await patchBuildPlans([plan.id], (current) => ({
    materialSourcing: withList(current.materialSourcing, list),
  }));
}

export async function saveJobRecord(plan: BuildPlanRecord, record: JobRecord): Promise<void> {
  const added = await db.transaction('rw', db.jobRecords, async () => {
    if (await db.jobRecords.get(record.id)) return false;
    await db.jobRecords.add(record);
    return true;
  });
  if (!added) return;
  const list = await db.jobRecords.get(`list-${plan.id}`);
  if (list && !list.applied && record.startedAt >= list.startedAt) {
    await addListToHave(plan, list);
    await db.jobRecords.put({ ...list, applied: true, updatedAt: Date.now() });
  }
  scheduleSync(record.characterId, { collections: ['jobRecords'] });
}
