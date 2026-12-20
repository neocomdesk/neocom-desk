import { esiGet, ESI_BASE } from './esiClient.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { esiNames, type OfficerRunDeps } from './discordOfficerRun.js';
import { postOnce, readFeedInstall } from './discordOfficerPost.js';
import { HOUR_MS } from './timeConstants.js';
import {
  REMINDER_LEAD_MS,
  structureAlertKey,
  structureAlertMessage,
  timerId,
  timerKey,
  timerReminderMessage,
  type StructureAlert,
  type StructureNames,
} from './discordStructureFeed.js';

export const DISCORD_TIMERS = 'discordTimers';
const TIMER_BATCH = 100;

export async function characterCorporation(
  characterId: number,
  fetchImpl: typeof fetch = fetch
): Promise<number | null> {
  const got = await esiGet(`${ESI_BASE}/characters/${characterId}/`, { fetchImpl });
  if (got.kind !== 'ok' || !isPlainRecord(got.body)) return null;
  const id = got.body.corporation_id;
  return isFiniteNumber(id) && id > 0 ? id : null;
}

async function namesFor(
  deps: OfficerRunDeps,
  typeId: number | null,
  systemId: number | null
): Promise<StructureNames> {
  const names = await esiNames(
    [typeId, systemId].filter((id): id is number => id !== null),
    deps.fetchImpl
  );
  return {
    type: (typeId !== null ? names.get(typeId) : undefined) ?? 'A structure',
    system: (systemId !== null ? names.get(systemId) : undefined) ?? 'space',
  };
}

async function saveTimer(
  deps: OfficerRunDeps,
  corporationId: number,
  alert: StructureAlert
): Promise<void> {
  if (alert.timerEndMs === null) return;
  await deps.db
    .collection(DISCORD_TIMERS)
    .doc(`${corporationId}_${timerId(alert.structureId, alert.timerEndMs)}`)
    .set({
      corporationId,
      structureId: alert.structureId,
      structureTypeId: alert.structureTypeId,
      systemId: alert.systemId,
      endMs: alert.timerEndMs,
    });
}

export async function postStructureAlertsToOfficers(
  deps: OfficerRunDeps,
  characterId: number,
  alerts: readonly StructureAlert[]
): Promise<void> {
  const corporationId = await characterCorporation(characterId, deps.fetchImpl);
  if (corporationId === null) return;
  if (!(await readFeedInstall(deps.db, corporationId, 'structures'))) return;
  for (const alert of alerts) {
    try {
      await saveTimer(deps, corporationId, alert);
      const names = await namesFor(deps, alert.structureTypeId, alert.systemId);
      await postOnce(
        deps,
        corporationId,
        'structures',
        structureAlertKey(alert),
        structureAlertMessage(alert, names, deps.appUrl)
      );
    } catch (err) {
      deps.log('Discord structure alert failed', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
}

export interface TimerReminderSummary {
  reminded: number;
  purged: number;
}

export async function runTimerReminders(deps: OfficerRunDeps): Promise<TimerReminderSummary> {
  const now = deps.now();
  const timers = deps.db.collection(DISCORD_TIMERS);
  const due = await timers
    .where('endMs', '>', now)
    .where('endMs', '<=', now + REMINDER_LEAD_MS)
    .limit(TIMER_BATCH)
    .get();
  let reminded = 0;
  for (const doc of due.docs) {
    const t = doc.data();
    if (!isFiniteNumber(t.corporationId) || !isFiniteNumber(t.structureId)) continue;
    if (!isFiniteNumber(t.endMs)) continue;
    try {
      if (!(await readFeedInstall(deps.db, t.corporationId, 'structures'))) continue;
      const names = await namesFor(
        deps,
        isFiniteNumber(t.structureTypeId) ? t.structureTypeId : null,
        isFiniteNumber(t.systemId) ? t.systemId : null
      );
      const outcome = await postOnce(
        deps,
        t.corporationId,
        'structures',
        timerKey(t.structureId, t.endMs),
        timerReminderMessage(t.endMs, names, deps.appUrl)
      );
      if (outcome === 'sent') reminded++;
      if (outcome === 'sent' || outcome === 'duplicate') await doc.ref.delete();
    } catch (err) {
      deps.log('Discord timer reminder failed', {
        corporationId: t.corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  const stale = await timers
    .where('endMs', '<', now - HOUR_MS)
    .limit(TIMER_BATCH)
    .get();
  if (!stale.empty) {
    const batch = deps.db.batch();
    for (const doc of stale.docs) batch.delete(doc.ref);
    await batch.commit();
  }
  return { reminded, purged: stale.size };
}
