import { ESI_BASE, ESI_USER_AGENT, esiGet } from './esiClient.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import {
  applicantMessage,
  applicationKey,
  claimKey,
  claimMessage,
  killKey,
  killMessage,
  killSummary,
  killmailFacts,
  parseZkillRefs,
  planKillFeed,
  type CorpApplication,
} from './discordOfficerFeed.js';
import { postOnce, readFeedInstall, type OfficerPostDeps } from './discordOfficerPost.js';
import { DISCORD_GUILDS } from './discordInstallTypes.js';
import type { OfficerClaimPost } from './srpStore.js';

export const DISCORD_KILL_FEED = 'discordKillFeed';
export const ZKILL_CORP_API = 'https://zkillboard.com/api/corporationID';
const ZKILL_GAP_MS = 1_100;
const ZKILL_TIMEOUT_MS = 15_000;
const KILL_FEED_CORPS_PER_RUN = 25;
const KILL_FEED_BUDGET_MS = 150_000;
const ROTATION_MS = 15 * 60_000;

export interface OfficerRunDeps extends OfficerPostDeps {
  appUrl: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export async function esiNames(
  ids: readonly number[],
  fetchImpl: typeof fetch = fetch
): Promise<Map<number, string>> {
  const names = new Map<number, string>();
  const unique = [...new Set(ids)].filter((id) => id > 0);
  if (unique.length === 0) return names;
  const got = await esiGet(`${ESI_BASE}/universe/names/`, { body: unique, fetchImpl });
  if (got.kind !== 'ok' || !Array.isArray(got.body)) return names;
  for (const row of got.body) {
    if (isPlainRecord(row) && isFiniteNumber(row.id) && typeof row.name === 'string') {
      names.set(row.id, row.name);
    }
  }
  return names;
}

export async function postClaimToOfficers(
  deps: OfficerRunDeps,
  corporationId: number,
  claim: OfficerClaimPost
): Promise<void> {
  if (!(await readFeedInstall(deps.db, corporationId, 'officer'))) return;
  const names = await esiNames([claim.hullTypeId], deps.fetchImpl);
  const content = claimMessage(
    {
      pilot: claim.pilotName,
      ship: names.get(claim.hullTypeId) ?? 'a ship',
      amount: claim.amount,
    },
    claim.killmailId,
    deps.appUrl
  );
  await postOnce(deps, corporationId, 'officer', claimKey(claim.killmailId), content);
}

export async function postApplicationsToOfficers(
  deps: OfficerRunDeps,
  applications: readonly CorpApplication[]
): Promise<void> {
  const seen = new Set<string>();
  for (const app of applications) {
    const key = applicationKey(app.corporationId, app.applicantId);
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      if (!(await readFeedInstall(deps.db, app.corporationId, 'officer'))) continue;
      const names = await esiNames([app.applicantId], deps.fetchImpl);
      const name = names.get(app.applicantId) ?? `Character ${app.applicantId}`;
      await postOnce(deps, app.corporationId, 'officer', key, applicantMessage(name, deps.appUrl));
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
    const res = await fetchImpl(`${ZKILL_CORP_API}/${corporationId}/`, {
      headers: { 'User-Agent': ESI_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(ZKILL_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    return parseZkillRefs(await res.json());
  } catch {
    return null;
  }
}

const cursorRef = (deps: OfficerPostDeps, corporationId: number) =>
  deps.db.collection(DISCORD_KILL_FEED).doc(String(corporationId));

async function feedOneCorporation(
  deps: OfficerRunDeps,
  corporationId: number,
  fetchImpl: typeof fetch
): Promise<void> {
  const refs = await fetchZkillRefs(corporationId, fetchImpl);
  if (refs === null) {
    deps.log('Discord kill feed: zKillboard read failed', { corporationId });
    return;
  }
  const cursor = cursorRef(deps, corporationId);
  const last = (await cursor.get()).data()?.lastKillmailId;
  const plan = planKillFeed(refs, isFiniteNumber(last) ? last : null);
  if (plan.baseline !== null) {
    await cursor.set({ lastKillmailId: plan.baseline, updatedAt: deps.now() });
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
    const names = await esiNames(
      [facts.victimCharacterId, facts.shipTypeId, facts.systemId].filter(
        (id): id is number => id !== null
      ),
      fetchImpl
    );
    const summary = killSummary(ref.killmailId, corporationId, facts, ref.value, names);
    const outcome = await postOnce(
      deps,
      corporationId,
      'kills',
      killKey(ref.killmailId),
      killMessage(summary, deps.appUrl)
    );
    if (outcome === 'failed') break;
    advanced = ref.killmailId;
  }
  if (advanced !== null) await cursor.set({ lastKillmailId: advanced, updatedAt: deps.now() });
}

export interface KillFeedSummary {
  corporations: number;
}

export async function runKillFeed(deps: OfficerRunDeps): Promise<KillFeedSummary> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const guilds = await deps.db.collection(DISCORD_GUILDS).get();
  const corporationIds = [
    ...new Set(
      guilds.docs
        .map((doc) => doc.data().corporationId)
        .filter((id): id is number => isFiniteNumber(id))
    ),
  ];
  const start = corporationIds.length
    ? Math.floor(deps.now() / ROTATION_MS) % corporationIds.length
    : 0;
  const rotated = [...corporationIds.slice(start), ...corporationIds.slice(0, start)];
  const deadline = deps.now() + KILL_FEED_BUDGET_MS;
  let corporations = 0;
  for (const corporationId of rotated) {
    if (corporations >= KILL_FEED_CORPS_PER_RUN || deps.now() > deadline) break;
    try {
      if (!(await readFeedInstall(deps.db, corporationId, 'kills'))) continue;
      if (corporations > 0) await sleep(ZKILL_GAP_MS);
      corporations++;
      await feedOneCorporation(deps, corporationId, fetchImpl);
    } catch (err) {
      deps.log('Discord kill feed failed for a corporation', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { corporations };
}
