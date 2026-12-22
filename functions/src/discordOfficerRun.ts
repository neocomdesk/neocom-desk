import { ESI_BASE, ESI_USER_AGENT, esiGet } from './esiClient.js';
import { esiNames } from './esiNames.js';
import { isFiniteNumber } from './guards.js';
import {
  applicantMessage,
  applicationKey,
  claimKey,
  claimMessage,
  killKey,
  lossMessage,
  lossSummary,
  killmailFacts,
  type KillmailFacts,
  type ZkillRef,
  parseZkillRefs,
  planKillFeed,
  type CorpApplication,
} from './discordOfficerFeed.js';
import {
  installedCorporationIds,
  resolveFeedTarget,
  type FeedTarget,
} from './discordInstallStore.js';
import { DETECTED_WINDOW_MS, recordDetectedLoss, recordedIds } from './detectedLosses.js';
import { postOnce, type DiscordFeedDeps, type PostOutcome } from './discordOfficerPost.js';
import { sleep as defaultSleep } from './sleep.js';
import type { OfficerClaimPost } from './srpStore.js';

export const DISCORD_KILL_FEED = 'discordKillFeed';
export const ZKILL_LOSSES_API = 'https://zkillboard.com/api/losses/corporationID';
const ZKILL_GAP_MS = 1_100;
const ZKILL_TIMEOUT_MS = 15_000;
const KILL_FEED_CORPS_PER_RUN = 25;
const KILL_FEED_BUDGET_MS = 150_000;
const ROTATION_MS = 15 * 60_000;
const RECORD_READS_PER_RUN = 8;
const MAX_SKIPPED_IDS = 100;

export async function postClaimToOfficers(
  deps: DiscordFeedDeps,
  corporationId: number,
  claim: OfficerClaimPost
): Promise<void> {
  const target = await resolveFeedTarget(deps, corporationId, 'officer');
  if (!target) return;
  const { solarSystemId } = claim;
  const names = await esiNames(
    solarSystemId === undefined ? [claim.hullTypeId] : [claim.hullTypeId, solarSystemId],
    deps.fetchImpl
  );
  const { content, embeds } = claimMessage(
    {
      pilot: claim.pilotName,
      ship: names.get(claim.hullTypeId) ?? 'a ship',
      amount: claim.amount,
      system: (solarSystemId === undefined ? undefined : names.get(solarSystemId)) ?? null,
      hullTypeId: claim.hullTypeId,
    },
    claim.killmailId,
    target.appUrl
  );
  await postOnce(deps, target, 'officer', claimKey(claim.killmailId), content, { embeds });
}

export async function postApplicationsToOfficers(
  deps: DiscordFeedDeps,
  applications: readonly CorpApplication[]
): Promise<void> {
  const seen = new Set<string>();
  for (const app of applications) {
    const key = applicationKey(app.corporationId, app.applicantId);
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      const target = await resolveFeedTarget(deps, app.corporationId, 'officer');
      if (!target) continue;
      const names = await esiNames([app.applicantId], deps.fetchImpl);
      const name = names.get(app.applicantId) ?? `Character ${app.applicantId}`;
      await postOnce(deps, target, 'officer', key, applicantMessage(name, target.appUrl));
    } catch (err) {
      deps.log('Discord application post failed', {
        corporationId: app.corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
}

async function fetchZkillRefs(corporationId: number, fetchImpl: typeof fetch) {
  try {
    const res = await fetchImpl(`${ZKILL_LOSSES_API}/${corporationId}/`, {
      headers: { 'User-Agent': ESI_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(ZKILL_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return parseZkillRefs(await res.json());
  } catch {
    return null;
  }
}

const cursorRef = (deps: DiscordFeedDeps, corporationId: number) =>
  deps.db.collection(DISCORD_KILL_FEED).doc(String(corporationId));

async function postLoss(
  deps: DiscordFeedDeps,
  target: FeedTarget,
  ref: ZkillRef,
  facts: KillmailFacts,
  fetchImpl: typeof fetch
): Promise<PostOutcome> {
  const names = await esiNames(
    [facts.victimCharacterId, facts.shipTypeId, facts.systemId].filter(
      (id): id is number => id !== null
    ),
    fetchImpl
  );
  const { content, embeds } = lossMessage(lossSummary(ref, facts, names), target.appUrl);
  return postOnce(deps, target, 'kills', killKey(ref.killmailId), content, { embeds });
}

export async function postDetectedLoss(
  deps: DiscordFeedDeps,
  corporationId: number,
  ref: ZkillRef,
  facts: KillmailFacts
): Promise<void> {
  const target = await resolveFeedTarget(deps, corporationId, 'kills');
  if (target) await postLoss(deps, target, ref, facts, deps.fetchImpl ?? fetch);
}

interface Cursor {
  lastKillmailId?: unknown;
  recordedFloorId?: unknown;
  skippedIds?: unknown;
}

async function recordNewLosses(
  deps: DiscordFeedDeps,
  corporationId: number,
  refs: readonly ZkillRef[],
  cursor: Cursor,
  fetchImpl: typeof fetch,
  deadline: number
): Promise<void> {
  const floor = cursor.recordedFloorId;
  const skipped = new Set(Array.isArray(cursor.skippedIds) ? (cursor.skippedIds as number[]) : []);
  const newest = refs
    .filter(
      (ref) => (!isFiniteNumber(floor) || ref.killmailId > floor) && !skipped.has(ref.killmailId)
    )
    .sort((a, b) => b.killmailId - a.killmailId);
  const known = await recordedIds(
    deps.db,
    corporationId,
    newest.map((ref) => ref.killmailId)
  );
  const write = async (patch: Record<string, unknown>): Promise<void> => {
    await cursorRef(deps, corporationId).set(patch, { merge: true });
  };
  let reads = 0;
  const added: number[] = [];
  const settle = async (): Promise<void> => {
    if (added.length > 0)
      await write({ skippedIds: [...skipped, ...added].slice(-MAX_SKIPPED_IDS) });
  };
  for (const ref of newest) {
    if (known.has(ref.killmailId)) continue;
    if (reads++ >= RECORD_READS_PER_RUN || deps.now() > deadline) return settle();
    const km = await esiGet(`${ESI_BASE}/killmails/${ref.killmailId}/${ref.hash}/`, { fetchImpl });
    const facts = km.kind === 'ok' ? killmailFacts(km.body) : null;
    if (!facts) {
      if (km.kind !== 'not-found') return settle();
      added.push(ref.killmailId);
      continue;
    }
    if (facts.killedAt === null || facts.shipTypeId === null || facts.systemId === null) {
      added.push(ref.killmailId);
      continue;
    }
    if (deps.now() - facts.killedAt > DETECTED_WINDOW_MS) {
      await write({ recordedFloorId: ref.killmailId });
      return settle();
    }
    if (facts.victimCorporationId !== corporationId) {
      added.push(ref.killmailId);
      continue;
    }
    await recordDetectedLoss(deps.db, corporationId, {
      killmailId: ref.killmailId,
      hash: ref.hash,
      victimCharacterId: facts.victimCharacterId,
      hullTypeId: facts.shipTypeId,
      solarSystemId: facts.systemId,
      killedAt: facts.killedAt,
      value: ref.value,
      source: 'zkillboard',
      detectedAt: deps.now(),
    });
  }
  return settle();
}

async function postNewLosses(
  deps: DiscordFeedDeps,
  target: FeedTarget,
  refs: readonly ZkillRef[],
  last: unknown,
  fetchImpl: typeof fetch
): Promise<void> {
  const corporationId = target.install.corporationId;
  const cursor = cursorRef(deps, corporationId);
  const plan = planKillFeed(refs, isFiniteNumber(last) ? last : null);
  if (plan.baseline !== null) {
    await cursor.set({ lastKillmailId: plan.baseline, updatedAt: deps.now() }, { merge: true });
    return;
  }
  let advanced: number | null = null;
  for (const ref of plan.toPost) {
    const km = await esiGet(`${ESI_BASE}/killmails/${ref.killmailId}/${ref.hash}/`, { fetchImpl });
    if (km.kind === 'not-found') {
      advanced = ref.killmailId;
      continue;
    }
    const facts = km.kind === 'ok' ? killmailFacts(km.body) : null;
    if (!facts) {
      deps.log('Discord kill feed: killmail read failed', { corporationId });
      break;
    }
    if (facts.victimCorporationId !== corporationId) {
      advanced = ref.killmailId;
      continue;
    }
    const outcome = await postLoss(deps, target, ref, facts, fetchImpl);
    if (outcome === 'failed') break;
    advanced = ref.killmailId;
  }
  if (advanced !== null) {
    await cursor.set({ lastKillmailId: advanced, updatedAt: deps.now() }, { merge: true });
  }
}

async function feedOneCorporation(
  deps: DiscordFeedDeps,
  corporationId: number,
  target: FeedTarget | null,
  fetchImpl: typeof fetch,
  deadline: number
): Promise<void> {
  const refs = await fetchZkillRefs(corporationId, fetchImpl);
  if (refs === null) {
    deps.log('Discord kill feed: zKillboard read failed', { corporationId });
    return;
  }
  const cursor: Cursor = (await cursorRef(deps, corporationId).get()).data() ?? {};
  await recordNewLosses(deps, corporationId, refs, cursor, fetchImpl, deadline);
  if (target) await postNewLosses(deps, target, refs, cursor.lastKillmailId, fetchImpl);
}

export interface KillFeedSummary {
  corporations: number;
}

export async function runKillFeed(deps: DiscordFeedDeps): Promise<KillFeedSummary> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? defaultSleep;
  const corporationIds = await installedCorporationIds(deps.db);
  const start = corporationIds.length
    ? Math.floor(deps.now() / ROTATION_MS) % corporationIds.length
    : 0;
  const rotated = [...corporationIds.slice(start), ...corporationIds.slice(0, start)];
  const deadline = deps.now() + KILL_FEED_BUDGET_MS;
  let corporations = 0;
  for (const corporationId of rotated) {
    if (corporations >= KILL_FEED_CORPS_PER_RUN || deps.now() > deadline) break;
    try {
      const target = await resolveFeedTarget(deps, corporationId, 'kills');
      if (corporations > 0) await sleep(ZKILL_GAP_MS);
      corporations++;
      await feedOneCorporation(deps, corporationId, target, fetchImpl, deadline);
    } catch (err) {
      deps.log('Discord kill feed failed for a corporation', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { corporations };
}
