import { HttpsError } from 'firebase-functions/v2/https';
import { requireLiveRoles, signedInCharacter, type Caller } from './actorAuth.js';
import { encryptRefreshToken } from './alertGrantCrypto.js';
import {
  MAX_KILLMAIL_PAGES,
  type CorpKillmailReader,
  type KillmailListEntry,
} from './corpKillmailEsi.js';
import {
  CORP_KILLMAIL_GRANTS_COLLECTION,
  killmailGrantOf,
  killmailGrantRef,
  type ActiveKillmailGrant,
  type CorpKillmailGrantDoc,
  type KillmailCursor,
  type KillmailStopReason,
  type StoppedKillmailGrant,
} from './corpKillmailGrantDoc.js';
import { CORP_KILLMAIL_SCOPES } from './corpSyncScopes.js';
import { decideRoles, type BookCall } from './corpTaxBook.js';
import {
  DETECTED_WINDOW_DAYS,
  recordAndPostLoss,
  recordedIds,
  type LossDeps,
} from './detectedLosses.js';
import {
  redeemGrantTokens,
  refreshStoredToken,
  revokeStoredToken,
  type GrantTarget,
  type GrantTokenDeps,
} from './grantToken.js';
import { sleep as defaultSleep } from './sleep.js';
import { withinWindow, type SrpKillmailSource } from './srpKillmail.js';
import { appendSrpAudit, authorizeSrpOfficer, type SrpDeps } from './srpStore.js';

export { CORP_KILLMAIL_GRANTS_COLLECTION };

export const KILLMAILS_PER_RUN = 40;
const RUN_BUDGET_MS = 120_000;
const ZKILL_GAP_MS = 1_100;
const MAX_FAILURES = 3;
const LABEL = 'Corp killmail grant';

export interface CorpKillmailDeps extends SrpDeps, GrantTokenDeps {
  listKillmails: CorpKillmailReader;
  killmails: SrpKillmailSource;
  lossPost?: LossDeps['lossPost'];
  sleep?: (ms: number) => Promise<void>;
}

const targetOf = (deps: CorpKillmailDeps, corporationId: number): GrantTarget => ({
  ref: killmailGrantRef(deps.db, corporationId),
  purpose: 'corpKillmailGrant',
  label: LABEL,
  kind: 'killmails',
});

const revokeToken = (
  deps: CorpKillmailDeps,
  grant: CorpKillmailGrantDoc | undefined,
  keepToken?: string
): Promise<boolean> =>
  grant?.status === 'active'
    ? revokeStoredToken(deps, targetOf(deps, grant.corporationId), grant, keepToken)
    : Promise.resolve(false);

const reasonOf = (err: unknown): string | undefined =>
  err instanceof HttpsError ? (err.details as { reason?: string } | undefined)?.reason : undefined;

export async function saveCorpKillmailGrant(
  deps: CorpKillmailDeps,
  caller: Caller,
  input: { corporationId: number; accessToken: string; refreshToken: string }
): Promise<{ characterId: number; enabledAt: number }> {
  const { corporationId } = input;
  const { claims, refreshed } = await redeemGrantTokens(deps, caller, input, {
    scopes: CORP_KILLMAIL_SCOPES,
    label: LABEL,
    wrongScopes: 'Token must carry exactly the corporation killmail scopes',
  });
  const { characterId, name: characterName, clientId } = claims;
  await requireLiveRoles(
    deps,
    { characterId, claims, accessToken: refreshed.accessToken },
    {
      corporationId,
      need: 'isDirector',
      denied: { message: 'Only a CEO or Director can turn this on', reason: 'not-a-director' },
    }
  );
  const now = deps.now();
  const grant: ActiveKillmailGrant = {
    status: 'active',
    corporationId,
    characterId,
    characterName,
    clientId,
    encryptedRefreshToken: encryptRefreshToken(
      refreshed.refreshToken,
      characterId,
      deps.key(),
      'corpKillmailGrant'
    ),
    enabledAt: now,
    lastRunAt: 0,
  };
  const ref = killmailGrantRef(deps.db, corporationId);
  const previous = await deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as CorpKillmailGrantDoc | undefined;
    tx.set(ref, grant);
    appendSrpAudit(tx, deps, corporationId, grant, 'killmailsOn', {});
    return held;
  });
  await revokeToken(deps, previous, refreshed.refreshToken);
  return { characterId, enabledAt: now };
}

export async function revokeCorpKillmailGrant(
  deps: CorpKillmailDeps,
  caller: Caller,
  call: BookCall
): Promise<{ deleted: boolean }> {
  const callerId = signedInCharacter(caller);
  const { corporationId } = call;
  const grant = await killmailGrantOf(deps.db, corporationId);
  const byHolder = grant?.characterId === callerId;
  const actor = byHolder ? grant : await authorizeSrpOfficer(deps, caller, call, 'director');
  const ref = killmailGrantRef(deps.db, corporationId);
  const removed = await deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as CorpKillmailGrantDoc | undefined;
    if (!held || (byHolder && held.characterId !== callerId)) return undefined;
    tx.delete(ref);
    appendSrpAudit(tx, deps, corporationId, actor, 'killmailsOff', {});
    return held;
  });
  await revokeToken(deps, removed);
  return { deleted: removed !== undefined };
}

export async function deleteCorpKillmailGrantsHeldBy(
  deps: CorpKillmailDeps,
  characterId: number
): Promise<number> {
  const snap = await deps.db
    .collection(CORP_KILLMAIL_GRANTS_COLLECTION)
    .where('characterId', '==', characterId)
    .get();
  for (const doc of snap.docs) {
    await revokeCorpKillmailGrant(
      deps,
      { uid: `char:${characterId}`, ownerHash: '' },
      { corporationId: Number(doc.id) }
    );
  }
  return snap.size;
}

async function stopGrant(
  deps: CorpKillmailDeps,
  grant: ActiveKillmailGrant,
  stoppedReason: KillmailStopReason
): Promise<'stopped'> {
  const { corporationId, characterId, characterName, enabledAt, lastReadAt } = grant;
  const ref = killmailGrantRef(deps.db, corporationId);
  const stopped: StoppedKillmailGrant = {
    status: 'stopped',
    corporationId,
    characterId,
    characterName,
    enabledAt,
    ...(lastReadAt === undefined ? {} : { lastReadAt }),
    stoppedAt: deps.now(),
    stoppedReason,
  };
  const written = await deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as ActiveKillmailGrant | undefined;
    if (held?.encryptedRefreshToken !== grant.encryptedRefreshToken) return false;
    tx.set(ref, stopped);
    appendSrpAudit(tx, deps, corporationId, grant, 'killmailsStopped', { reason: stoppedReason });
    return true;
  });
  deps.log(`${LABEL} stopped`, { corporationId, reason: stoppedReason });
  if (written && stoppedReason !== 'token-revoked' && stoppedReason !== 'grant-unreadable') {
    await revokeToken(deps, grant);
  }
  return 'stopped';
}

async function patchGrant(
  deps: CorpKillmailDeps,
  grant: ActiveKillmailGrant,
  patch: Partial<Pick<ActiveKillmailGrant, 'lastRunAt' | 'lastReadAt' | 'refused' | 'cursor'>>
): Promise<void> {
  const ref = killmailGrantRef(deps.db, grant.corporationId);
  await deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as ActiveKillmailGrant | undefined;
    if (held?.encryptedRefreshToken === grant.encryptedRefreshToken) tx.update(ref, patch);
  });
}

function startCursor(entries: readonly KillmailListEntry[]): KillmailCursor {
  const newest = entries.reduce((max, e) => Math.max(max, e.killmailId), 0);
  return { high: newest, low: newest + 1 };
}

function unread(entries: readonly KillmailListEntry[], cursor: KillmailCursor) {
  const byId = [...entries].sort((a, b) => a.killmailId - b.killmailId);
  const listed = new Map(entries.map((e) => [e.killmailId, e]));
  cursor.skipped = (cursor.skipped ?? []).filter((id) => listed.has(id));
  return [
    ...byId.filter((e) => e.killmailId > cursor.high),
    ...byId.filter((e) => e.killmailId < cursor.low).reverse(),
    ...cursor.skipped.map((id) => listed.get(id)!),
  ].slice(0, KILLMAILS_PER_RUN);
}

async function recordLosses(
  deps: CorpKillmailDeps,
  grant: ActiveKillmailGrant,
  entries: readonly KillmailListEntry[],
  deadline: number
): Promise<{ cursor: KillmailCursor; backoff: boolean }> {
  const { corporationId, enabledAt } = grant;
  const cursor = { ...(grant.cursor ?? startCursor(entries)) };
  const queue = unread(entries, cursor);
  const known = await recordedIds(
    deps.db,
    corporationId,
    queue.map((e) => e.killmailId)
  );
  const sleep = deps.sleep ?? defaultSleep;
  let failures = 0;
  for (const entry of queue) {
    const { killmailId } = entry;
    const now = deps.now();
    if (now > deadline || failures === MAX_FAILURES) break;
    let failed = false;
    if (!known.has(killmailId)) {
      let km;
      try {
        km = await deps.killmails.killmail(killmailId, entry.hash);
      } catch (err) {
        const reason = reasonOf(err);
        if (reason === 'esi-backoff') return { cursor, backoff: true };
        failed = reason !== 'killmail-not-found';
      }
      if (km && !withinWindow(km.killedAt, now, DETECTED_WINDOW_DAYS)) {
        if (killmailId < cursor.low) {
          cursor.low = 0;
          break;
        }
      } else if (km?.victim.corporationId === corporationId) {
        await sleep(ZKILL_GAP_MS);
        await recordAndPostLoss(deps, corporationId, entry, km, 'corporation', enabledAt);
      }
    }
    cursor.skipped = (cursor.skipped ?? []).filter((id) => id !== killmailId);
    if (failed) {
      cursor.skipped.push(killmailId);
      failures += 1;
    }
    cursor.high = Math.max(cursor.high, killmailId);
    cursor.low = Math.min(cursor.low, killmailId);
  }
  return { cursor, backoff: false };
}

type RunOutcome = 'read' | 'skipped' | 'stopped' | 'backoff';

async function readCorporation(
  deps: CorpKillmailDeps,
  initial: ActiveKillmailGrant,
  deadline: number
): Promise<RunOutcome> {
  const { corporationId, characterId } = initial;
  const refreshed = await refreshStoredToken(deps, targetOf(deps, corporationId), initial);
  if (refreshed.kind === 'skip') return 'skipped';
  if (refreshed.kind === 'dead') return stopGrant(deps, refreshed.grant, 'token-revoked');
  if (refreshed.kind === 'unreadable') return stopGrant(deps, refreshed.grant, 'grant-unreadable');
  const { accessToken, grant } = refreshed;
  await patchGrant(deps, grant, { lastRunAt: deps.now() });

  const refused = async (): Promise<RunOutcome> => {
    if (grant.refused) return stopGrant(deps, grant, 'esi-refused');
    await patchGrant(deps, grant, { refused: true });
    return 'skipped';
  };
  let identity;
  try {
    identity = await deps.readIdentity(characterId, accessToken);
  } catch (err) {
    const reason = reasonOf(err);
    if (reason === 'esi-forbidden') return refused();
    return reason === 'esi-backoff' ? 'backoff' : 'skipped';
  }
  if (identity.corporationId !== corporationId) return stopGrant(deps, grant, 'left-corp');
  if (!decideRoles(identity.roles, identity.ceoId === characterId).isDirector) {
    return stopGrant(deps, grant, 'role-lost');
  }

  const list = await deps.listKillmails(corporationId, accessToken);
  if (list.kind === 'backoff') return 'backoff';
  if (list.kind === 'unavailable') return 'skipped';
  if (list.kind === 'refused') return refused();
  if (list.pages > MAX_KILLMAIL_PAGES) {
    deps.log('Corp killmail list is longer than one run reads', {
      corporationId,
      pages: list.pages,
    });
  }
  const { cursor, backoff } = await recordLosses(deps, grant, list.killmails, deadline);
  await patchGrant(deps, grant, {
    cursor,
    refused: false,
    ...(backoff ? {} : { lastReadAt: deps.now() }),
  });
  return backoff ? 'backoff' : 'read';
}

export async function runCorpKillmails(
  deps: CorpKillmailDeps
): Promise<{ grants: number; read: number; skipped: number; stopped: number }> {
  const snap = await deps.db
    .collection(CORP_KILLMAIL_GRANTS_COLLECTION)
    .where('status', '==', 'active')
    .get();
  const due = snap.docs
    .map((doc) => doc.data() as ActiveKillmailGrant)
    .sort((a, b) => a.lastRunAt - b.lastRunAt);
  const summary = { grants: due.length, read: 0, skipped: 0, stopped: 0 };
  const deadline = deps.now() + RUN_BUDGET_MS;
  for (const grant of due) {
    if (deps.now() > deadline) break;
    let outcome: RunOutcome;
    try {
      outcome = await readCorporation(deps, grant, deadline);
    } catch (err) {
      deps.log('Corp killmail read failed', {
        corporationId: grant.corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
      outcome = 'skipped';
    }
    if (outcome === 'backoff') break;
    summary[outcome] += 1;
  }
  return summary;
}
