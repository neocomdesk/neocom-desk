import { isPlainRecord } from '@/engine/guards';
import {
  REMOTE_COLLECTIONS,
  type SyncedCollectionName,
  type SyncedFaqItemId,
} from './syncedCollections';

export type SyncGroup = SyncedFaqItemId;
export type SyncChoiceKey = SyncGroup | 'all';

export interface SyncChoiceEntry {
  off: boolean;
  at: number;
}

export type SyncChoice = Partial<Record<SyncChoiceKey, SyncChoiceEntry>>;

export const SYNC_CHOICE_FIELD = 'syncChoice';

export interface RemoteSyncChoice {
  ownerHash: string;
  groups: SyncChoice;
}

export const SYNC_GROUPS: readonly SyncGroup[] = [
  ...new Set(REMOTE_COLLECTIONS.map((c) => c.faqItem)),
];

const NEVER_CHOSEN: SyncChoiceEntry = { off: false, at: 0 };

export function parseSyncChoice(value: unknown): SyncChoice {
  if (!isPlainRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, entry]) =>
        isPlainRecord(entry) && typeof entry.off === 'boolean' && typeof entry.at === 'number'
    )
  );
}

export function mergeSyncChoices(a: SyncChoice, b: SyncChoice): SyncChoice {
  const merged: SyncChoice = { ...a };
  for (const [key, entry] of Object.entries(b) as [SyncChoiceKey, SyncChoiceEntry][]) {
    if (entry.at > (merged[key]?.at ?? -Infinity)) merged[key] = entry;
  }
  return merged;
}

export function sameSyncChoice(a: SyncChoice, b: SyncChoice): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<SyncChoiceKey>;
  return [...keys].every((key) => sameEntry(a[key], b[key]));
}

function sameEntry(a = NEVER_CHOSEN, b = NEVER_CHOSEN): boolean {
  return a.off === b.off && a.at === b.at;
}

export function groupChoice(choice: SyncChoice, group: SyncGroup): SyncChoiceEntry {
  const all = choice.all ?? NEVER_CHOSEN;
  const own = choice[group] ?? NEVER_CHOSEN;
  return { off: all.off || own.off, at: Math.max(all.at, own.at) };
}

export function unappliedGroups(applied: SyncChoice, choice: SyncChoice): SyncGroup[] {
  return SYNC_GROUPS.filter((group) => !sameEntry(applied[group], groupChoice(choice, group)));
}

export function parseRemoteSyncChoice(value: unknown): RemoteSyncChoice | null {
  return isPlainRecord(value) && typeof value.ownerHash === 'string'
    ? { ownerHash: value.ownerHash, groups: parseSyncChoice(value.groups) }
    : null;
}

export function collectionsOf(group: SyncGroup): SyncedCollectionName[] {
  return REMOTE_COLLECTIONS.filter((c) => c.faqItem === group).map((c) => c.remoteName);
}

export function collectionsOff(choice: SyncChoice): Set<SyncedCollectionName> {
  return new Set(
    SYNC_GROUPS.filter((group) => groupChoice(choice, group).off).flatMap(collectionsOf)
  );
}
