import { getValidAccessToken } from '@/auth/session';
import { db } from '@/db';
import { soonestRows, type ProjectionRow } from '@/engine/projection';
import { HOUR_MS } from '@/lib/age';
import { callSignedIn } from '@/sync/signedInCallable';
import { callableErrorReason } from '@/lib/callableError';
import type { DiscordAlertsSaved } from '../../../functions/src/discordInstallModel';
import type { NotificationEventId } from './events';
import { DM_EVENT_IDS, discordDmEvents, rememberDiscordDmEvents } from './discordDmState';
import { routeRulesForServer } from './nearbyRouteRules';
import { currentHub } from './pollDomains/priceAlerts';
import { hydrateNotificationPreferences, useNotificationPreferences } from './preferencesStore';
import { quietHoursPayload } from './quietTime';
import { readServerInputs } from './serverEventInputs';
import { isServerPushedEvent } from './serverEvents';

async function zoneOf(characterId: number) {
  const [hub, quickbar] = await Promise.all([
    currentHub(characterId),
    db.quickbars.get(String(characterId)),
  ]);
  return { regionId: hub.regionId, typeIds: (quickbar?.items ?? []).map((item) => item.typeId) };
}

async function payload(
  characterId: number,
  events: ReadonlySet<NotificationEventId>,
  rows: readonly ProjectionRow[] | undefined
) {
  await hydrateNotificationPreferences();
  const serverEvents = [...events].filter(isServerPushedEvent).sort();
  const serverInputs = await readServerInputs(characterId, serverEvents);
  const routeRules = await routeRulesForServer(
    new Map([[characterId, { serverEvents, serverInputs }]])
  );
  return {
    ...(rows ? {} : { events: [...events].sort() }),
    serverEvents,
    serverInputs,
    quietHours: quietHoursPayload(useNotificationPreferences.getState().value),
    ...(routeRules ? { routeRules } : {}),
    ...(events.has('priceZoneEntered') ? { zone: await zoneOf(characterId) } : {}),
    ...(rows ? { rows: soonestRows(rows) } : {}),
  };
}

const lastUpload = new Map<number, { body: string; at: number }>();

export async function saveDiscordDm(
  characterId: number,
  events: ReadonlySet<NotificationEventId>,
  rows?: readonly ProjectionRow[]
): Promise<void> {
  const data = await payload(characterId, events, rows);
  const body = JSON.stringify(data);
  const last = lastUpload.get(characterId);
  if (rows && last?.body === body && Date.now() - last.at < HOUR_MS) return;
  lastUpload.delete(characterId);
  const accessToken = await getValidAccessToken(characterId);
  const saved = await callSignedIn<unknown, DiscordAlertsSaved>(
    characterId,
    'saveDiscordAlertsCallable',
    { ...data, accessToken }
  );
  rememberDiscordDmEvents(
    characterId,
    DM_EVENT_IDS.filter((id) => saved.events.includes(id))
  );
  if (rows) lastUpload.set(characterId, { body, at: Date.now() });
}

export async function uploadDiscordDmRows(
  rowsByCharacter: ReadonlyMap<number, ProjectionRow[]>
): Promise<void> {
  for (const [characterId, rows] of rowsByCharacter) {
    try {
      await saveDiscordDm(characterId, discordDmEvents(characterId), rows);
    } catch (err) {
      if (callableErrorReason(err) === 'not-linked') {
        rememberDiscordDmEvents(characterId, []);
        continue;
      }
      console.error('Discord alert upload failed', err);
    }
  }
}
