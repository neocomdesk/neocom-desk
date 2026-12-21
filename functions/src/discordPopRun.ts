import type { Firestore } from 'firebase-admin/firestore';
import { EXTRACTIONS } from './corpTaxBook.js';
import { activeBook, bookRef } from './corpTaxBookStore.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { moonName as celestialMoonName } from './celestialNames.js';
import { popKey, popMessage } from './discordPostMessages.js';
import {
  forEachFeedCorporation,
  postOnce,
  wasPosted,
  type OfficerPostDeps,
} from './discordOfficerPost.js';
import { esiNames } from './discordOfficerRun.js';
import { isFiniteNumber } from './guards.js';
import { sdeRecord } from './sdeApi.js';
import type { PopExtraction } from './sharedPops.js';
import { extractionOf } from './sharedPopsStore.js';
import { DAY_MS } from './timeConstants.js';

export const POP_POST_WINDOW_MS = DAY_MS;
const POPS_PER_CORPORATION = 10;
const ORE_LISTED = 8;

export interface PopRunDeps extends OfficerPostDeps {
  appUrl: string;
  fetchImpl?: typeof fetch;
}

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
  deps: PopRunDeps,
  corporationId: number,
  install: DiscordInstall,
  fetchImpl: typeof fetch
) {
  const now = deps.now();
  const pops = (await corporationPops(deps.db, corporationId, now - POP_POST_WINDOW_MS, now)) ?? [];
  let posted = 0;
  for (const x of pops) {
    if (posted >= POPS_PER_CORPORATION) break;
    if (await wasPosted(deps, corporationId, popKey(x.id))) continue;
    const moon = await moonName(x.moonId, fetchImpl);
    if (moon === null) continue;
    posted++;
    const lines = install.features.popOre
      ? [...(x.oreLines ?? [])].sort((a, b) => b.quantity - a.quantity).slice(0, ORE_LISTED)
      : [];
    const names = lines.length
      ? await esiNames(
          lines.map((l) => l.typeId),
          fetchImpl
        )
      : null;
    const ore = names
      ? lines.flatMap((l) => {
          const name = names.get(l.typeId);
          return name ? [name] : [];
        })
      : null;
    const content = popMessage(
      {
        moon,
        autoFractureAt: Date.parse(x.naturalDecayTime),
        ore,
      },
      deps.appUrl
    );
    await postOnce(deps, corporationId, 'pops', popKey(x.id), content);
  }
}

export async function runPopPosts(deps: PopRunDeps): Promise<{ corporations: number }> {
  const fetchImpl = deps.fetchImpl ?? fetch;
  const corporations = await forEachFeedCorporation(
    deps,
    'pops',
    'Discord pop post failed for a corporation',
    (corporationId, target) => postCorporationPops(deps, corporationId, target.install, fetchImpl)
  );
  return { corporations };
}
