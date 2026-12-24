import { db } from '@/db';
import { INTERNAL_PREFIX, choiceAppliedKey } from './localBookkeeping';
import {
  groupChoice,
  mergeSyncChoices,
  parseSyncChoice,
  sameSyncChoice,
  unappliedGroups,
  type SyncChoice,
  type SyncChoiceKey,
  type SyncGroup,
} from './syncChoice';

export const SYNC_CHOICE_KEY = `${INTERNAL_PREFIX}choice`;

export async function readSyncChoice(): Promise<SyncChoice> {
  return parseSyncChoice((await db.settings.get(SYNC_CHOICE_KEY))?.value);
}

export async function writeSyncChoice(key: SyncChoiceKey, off: boolean): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const choice = await readSyncChoice();
    const at = Math.max(Date.now(), (choice[key]?.at ?? 0) + 1);
    await db.settings.put({ key: SYNC_CHOICE_KEY, value: { ...choice, [key]: { off, at } } });
  });
}

export async function adoptRemoteChoice(remote: SyncChoice): Promise<SyncChoice> {
  return db.transaction('rw', db.settings, async () => {
    const local = await readSyncChoice();
    const merged = mergeSyncChoices(local, remote);
    if (!sameSyncChoice(local, merged)) {
      await db.settings.put({ key: SYNC_CHOICE_KEY, value: merged });
    }
    return merged;
  });
}

export async function restampGroups(groups: readonly SyncGroup[]): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const choice = await readSyncChoice();
    for (const group of groups) {
      const at = Math.max(Date.now(), groupChoice(choice, group).at + 1);
      choice[group] = { off: choice[group]?.off ?? false, at };
    }
    await db.settings.put({ key: SYNC_CHOICE_KEY, value: choice });
  });
}

export const readAppliedChoice = async (characterId: number): Promise<SyncChoice> =>
  parseSyncChoice((await db.settings.get(choiceAppliedKey(characterId)))?.value);

export async function charactersAwaitingDeletion(): Promise<number[]> {
  const choice = await readSyncChoice();
  const ids = (await db.characters.orderBy('characterId').primaryKeys()) as number[];
  const applied = await Promise.all(ids.map(readAppliedChoice));
  return ids.filter((_, i) =>
    unappliedGroups(applied[i], choice).some((group) => groupChoice(choice, group).off)
  );
}
