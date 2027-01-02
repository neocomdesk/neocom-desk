import { readLocal, removeLocal, writeLocal } from '@/lib/safeLocalStorage';
import { isPlainRecord } from '../../../functions/src/guards';
import { NOTIFICATION_EVENT_IDS, type NotificationEventId } from './events';
import { eventEntry } from './eventEntries';
import { isServerPushedEvent } from './serverEvents';

const KEY = 'neocom.discordDm';

export const DM_EVENT_IDS: readonly NotificationEventId[] = NOTIFICATION_EVENT_IDS.filter(
  (id) =>
    id !== 'eveNotification' &&
    (isServerPushedEvent(id) || id === 'priceZoneEntered' || eventEntry(id).projection !== null)
);

function readAll(): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readLocal(KEY) ?? '{}');
    return isPlainRecord(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function discordDmEvents(characterId: number): ReadonlySet<NotificationEventId> {
  const held = readAll()[String(characterId)];
  return new Set(Array.isArray(held) ? DM_EVENT_IDS.filter((id) => held.includes(id)) : []);
}

export function hasDiscordDm(): boolean {
  return readLocal(KEY) !== null;
}

export function rememberDiscordDmEvents(
  characterId: number,
  events: Iterable<NotificationEventId>
): void {
  const all = readAll();
  const list = [...events];
  if (list.length === 0) delete all[String(characterId)];
  else all[String(characterId)] = list;
  if (Object.keys(all).length === 0) removeLocal(KEY);
  else writeLocal(KEY, JSON.stringify(all));
}
