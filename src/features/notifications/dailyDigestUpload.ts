import { db } from '@/db';
import { isDigestEventId, nextDigestSlot, type DigestEventId } from '@/engine/dailyDigest';
import type { ProjectionRow } from '@/engine/projection';
import i18n from '@/i18n';
import { DAY_MS } from '@/lib/age';
import { isEventEnabledFor } from './eventSelection';
import {
  characterEventPrefs,
  useNotificationPreferences,
  type NotificationPreferencesValue,
} from './preferencesStore';
import { readNotificationPermission } from './permission';
import { DIGEST_SUPPORTED_KEY } from './pushReach';
import { activeDigest } from './dailyDigestPrefs';
import { quietHoursPayload } from './quietTime';
import { DIGEST_STATE_KEY, type DigestState } from './dailyDigestPush';

export interface DigestUpload {
  nextSlot: number;
  eventsByCharacter: ReadonlyMap<number, readonly DigestEventId[]>;
}

export async function planDigestUpload(
  rowsByCharacter: ReadonlyMap<number, readonly ProjectionRow[]>,
  characterIds: readonly number[],
  now = Date.now()
): Promise<{
  rows: ReadonlyMap<number, readonly ProjectionRow[]>;
  digest: DigestUpload | null;
  held: readonly ProjectionRow[];
}> {
  const prefs = useNotificationPreferences.getState().value;
  const active = activeDigest(prefs);
  if (!active) return { rows: rowsByCharacter, digest: null, held: [] };

  const quiet = quietHoursPayload(prefs);
  const eventsByCharacter = new Map(
    characterIds.map((id) => [
      id,
      active.events.filter((event) =>
        isEventEnabledFor(characterEventPrefs(prefs, id), event, 'browser')
      ),
    ])
  );
  const held: ProjectionRow[] = [];
  const rows = new Map(
    [...rowsByCharacter].map(([id, own]) => [
      id,
      own.map((row) => {
        if (!isDigestEventId(row.eventId) || !eventsByCharacter.get(id)?.includes(row.eventId)) {
          return row;
        }
        const stamped = { ...row, digestAt: nextDigestSlot(row.fireAt, active.hour, quiet) };
        held.push(stamped);
        return stamped;
      }),
    ])
  );
  return {
    rows,
    held,
    digest: {
      nextSlot: nextDigestSlot(now, active.hour, quiet),
      eventsByCharacter,
    },
  };
}

export async function saveDigestState(
  held: readonly ProjectionRow[],
  now = Date.now()
): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const previous = (await db.settings.get(DIGEST_STATE_KEY))?.value as DigestState | undefined;
    const rows = Object.fromEntries(
      Object.entries(previous?.rows ?? {}).filter(([, row]) => now - row.fireAt < 7 * DAY_MS)
    );
    for (const { occurrenceKey, characterId, eventId, title, body, fireAt, digestAt } of held) {
      rows[occurrenceKey] = { characterId, eventId, title, body, fireAt, digestAt };
    }
    const value: DigestState = {
      language: i18n.language,
      copy: i18n.getResource(i18n.language, 'translation', 'notifications.dailyDigest') as
        Record<string, string> | undefined,
      rows,
    };
    await db.settings.put({ key: DIGEST_STATE_KEY, value });
  });
}

export async function readSummarizedKeys(
  prefs: NotificationPreferencesValue
): Promise<ReadonlySet<string>> {
  const active = activeDigest(prefs);
  if (!active || readNotificationPermission() !== 'granted') return new Set();
  if ((await db.settings.get(DIGEST_SUPPORTED_KEY))?.value !== true) {
    return new Set();
  }
  const state = (await db.settings.get(DIGEST_STATE_KEY))?.value as DigestState | undefined;
  return new Set(
    Object.entries(state?.rows ?? {})
      .filter(([, row]) => (active.events as readonly string[]).includes(row.eventId))
      .map(([key]) => key)
  );
}
