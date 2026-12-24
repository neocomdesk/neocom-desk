import { loadGrantedScopes } from '@/app/grantedScopes';
import { isSyncConfigured } from '@/app/syncStatus';
import { getValidAccessToken } from '@/auth/session';
import { db } from '@/db';
import { isNpcCorporationId } from '@/esi/entityIds';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { callSignedIn } from '@/sync/signedInCallable';
import { getSrpStatus } from '../srpClient';
import { loadLostLosses } from './lostLosses';

export const REPORT_EVERY_MS = 6 * HOUR_MS;
export const MAX_REPORTED_PER_CALL = 20;
const REPORT_WINDOW_MS = 30 * DAY_MS;
const REMEMBERED_IDS = 200;
const KILLMAIL_SCOPES = requiredScopesForEndpoints(['getCharacterKillmailsRecent']);

interface ReportState {
  at: number;
  ids: number[];
}

const stateKey = (characterId: number) => `sentLosses:${characterId}`;

function readState(characterId: number): ReportState {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(stateKey(characterId)) ?? 'null');
    const state = parsed as Partial<ReportState> | null;
    if (typeof state?.at === 'number' && Array.isArray(state.ids)) {
      return { at: state.at, ids: state.ids.filter((id) => typeof id === 'number') };
    }
  } catch {
    return { at: 0, ids: [] };
  }
  return { at: 0, ids: [] };
}

function writeState(characterId: number, state: ReportState): void {
  try {
    localStorage.setItem(
      stateKey(characterId),
      JSON.stringify({ at: state.at, ids: state.ids.slice(-REMEMBERED_IDS) })
    );
  } catch {
    return;
  }
}

export async function reportRecentLosses(
  characterId: number,
  signal: { cancelled: boolean },
  now: number = Date.now()
): Promise<void> {
  if (!isSyncConfigured()) return;
  const state = readState(characterId);
  if (now - state.at < REPORT_EVERY_MS) return;
  const corporationId = (await db.characters.get(characterId))?.corporationId;
  if (corporationId === undefined || isNpcCorporationId(corporationId)) return;
  const held = await loadGrantedScopes(characterId);
  if (!KILLMAIL_SCOPES.every((scope) => held.has(scope))) return;
  const losses = await loadLostLosses(characterId, corporationId);
  const known = new Set(state.ids);
  const fresh = losses
    .filter((loss) => !known.has(loss.killmailId) && now - loss.killedAt <= REPORT_WINDOW_MS)
    .slice(0, MAX_REPORTED_PER_CALL);
  if (signal.cancelled) return;
  if (fresh.length > 0) {
    const { takesLossReports } = await getSrpStatus(characterId, corporationId);
    if (signal.cancelled || takesLossReports === undefined) return;
    if (!takesLossReports) {
      writeState(characterId, { at: now, ids: state.ids });
      return;
    }
    await callSignedIn(characterId, 'reportLossesCallable', {
      corporationId,
      accessToken: await getValidAccessToken(characterId),
      losses: fresh.map((loss) => ({ killmailId: loss.killmailId, hash: loss.killmailHash })),
    });
  }
  writeState(characterId, {
    at: now,
    ids: [...state.ids, ...fresh.map((loss) => loss.killmailId)],
  });
}
