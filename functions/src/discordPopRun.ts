import type { Firestore } from 'firebase-admin/firestore';
import { EXTRACTIONS } from './corpTaxBook.js';
import { activeBook, bookRef } from './corpTaxBookStore.js';
import { forEachInstall, type FeedTarget } from './discordInstallStore.js';
import { moonName as celestialMoonName } from './celestialNames.js';
import { popKey, popMessage, type PopFacts } from './discordPostMessages.js';
import { postOnce, wasPosted, type DiscordFeedDeps } from './discordOfficerPost.js';
import { esiNames } from './esiNames.js';
import { isFiniteNumber } from './guards.js';
import { sdeRecord } from './sdeApi.js';
import type { OreLine, PopExtraction } from './sharedPops.js';
import { extractionOf } from './sharedPopsStore.js';
import { fetchFuzzworkPrices, JITA_STATION_ID } from './serverEventSources.js';
import { DAY_MS } from './timeConstants.js';

export const POP_POST_WINDOW_MS = DAY_MS;
const POPS_PER_CORPORATION = 10;
const ORE_LISTED = 8;

async function moonName(moonId: number, fetchImpl: typeof fetch): Promise<string | null> {
  const moon = await sdeRecord<{
    solarSystemID?: unknown;
    celestialIndex?: unknown;
    orbitIndex?: unknown;
  }>('mapMoons', moonId, fetchImpl);
  if (
    !moon ||
    !isFiniteNumber(moon.solarSystemID) ||
    !isFiniteNumber(moon.celestialIndex) ||
    !isFiniteNumber(moon.orbitIndex)
  ) {
    return null;
  }
  const system = (await esiNames([moon.solarSystemID], fetchImpl)).get(moon.solarSystemID);
  return system ? celestialMoonName(system, moon.celestialIndex, moon.orbitIndex) : null;
}

async function jitaSellValue(
  lines: readonly OreLine[],
  fetchImpl: typeof fetch
): Promise<number | null> {
  if (lines.length === 0) return null;
  const prices = await fetchFuzzworkPrices(
    JITA_STATION_ID,
    lines.map((l) => l.typeId),
    fetchImpl
  );
  let total = 0;
  for (const line of lines) {
    const price = prices?.get(line.typeId);
    if (price === undefined || price === null) return null;
    total += line.quantity * price;
  }
  return total;
}

async function popOreFacts(
  oreLines: readonly OreLine[],
  fetchImpl: typeof fetch
): Promise<PopFacts['ore']> {
  if (oreLines.length === 0) return null;
  const listed = [...oreLines].sort((a, b) => b.quantity - a.quantity).slice(0, ORE_LISTED);
  const [found, valueIsk] = await Promise.all([
    esiNames(
      listed.map((l) => l.typeId),
      fetchImpl
    ),
    jitaSellValue(oreLines, fetchImpl),
  ]);
  return {
    names: listed.flatMap((l) => found.get(l.typeId) ?? []),
    valueIsk,
    typeId: listed[0].typeId,
  };
}

export async function corporationPops(
  db: Firestore,
  corporationId: number,
  fromMs: number,
  toMs: number
): Promise<PopExtraction[] | null> {
  if (!(await activeBook(db, corporationId))) return null;
  const due = await bookRef(db, corporationId)
    .collection(EXTRACTIONS)
    .where('chunkArrivalTime', '>=', new Date(fromMs).toISOString())
    .where('chunkArrivalTime', '<=', new Date(toMs).toISOString())
    .get();
  return due.docs
    .flatMap((doc) => extractionOf(doc) ?? [])
    .filter((x) => !x.cancelledAt && (x.sourceCorporationId ?? corporationId) === corporationId)
    .sort((a, b) => a.chunkArrivalTime.localeCompare(b.chunkArrivalTime));
}

async function postCorporationPops(
  deps: DiscordFeedDeps,
  target: FeedTarget,
  fetchImpl: typeof fetch
) {
  const { install } = target;
  const corporationId = install.corporationId;
  const now = deps.now();
  const pops = (await corporationPops(deps.db, corporationId, now - POP_POST_WINDOW_MS, now)) ?? [];
  let posted = 0;
  for (const x of pops) {
    if (posted >= POPS_PER_CORPORATION) break;
    if (await wasPosted(deps, corporationId, popKey(x.id))) continue;
    const moon = await moonName(x.moonId, fetchImpl);
    if (moon === null) continue;
    posted++;
    const ore = install.features.popOre ? await popOreFacts(x.oreLines ?? [], fetchImpl) : null;
    const { content, embeds } = popMessage(
      {
        moon,
        autoFractureAt: Date.parse(x.naturalDecayTime),
        ore,
      },
      target.appUrl
    );
    await postOnce(deps, target, 'pops', popKey(x.id), content, { embeds });
  }
}

export async function runPopPosts(deps: DiscordFeedDeps): Promise<{ corporations: number }> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const corporations = await forEachInstall(
    deps,
    { feed: 'pops', failure: 'Discord pop post failed for a corporation' },
    (target) => postCorporationPops(deps, target, fetchImpl)
  );
  return { corporations };
}
