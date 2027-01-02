import { listRecordId } from './jobRecording';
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
    for (const { typeID, target } of list.materials) {
      if (target !== undefined) stock[typeID] = Math.max(stock[typeID] ?? 0, target);
    }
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
