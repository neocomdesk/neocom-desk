import { BOOKS_COLLECTION, EXTRACTIONS } from './corpTaxBook.js';
import { ESI_BASE, esiGet } from './esiClient.js';
import { popKey, popMessage } from './discordPostMessages.js';
import {
  installedCorporationIds,
  postOnce,
  readFeedInstall,
  type OfficerPostDeps,
} from './discordOfficerPost.js';
import { esiNames } from './discordOfficerRun.js';
import { isPlainRecord } from './guards.js';
import { extractionOf } from './sharedPopsStore.js';
import { HOUR_MS } from './timeConstants.js';

export const POP_POST_WINDOW_MS = 24 * HOUR_MS;
const POPS_PER_CORPORATION = 10;
const ORE_LISTED = 8;

export interface PopRunDeps extends OfficerPostDeps {
  appUrl: string;
  fetchImpl?: typeof fetch;
}

async function moonName(moonId: number, fetchImpl: typeof fetch): Promise<string> {
  const got = await esiGet(`${ESI_BASE}/universe/moons/${moonId}/`, { fetchImpl });
  const name = got.kind === 'ok' && isPlainRecord(got.body) ? got.body.name : null;
  return typeof name === 'string' ? name : 'a moon';
}

async function postCorporationPops(
  deps: PopRunDeps,
  corporationId: number,
  fetchImpl: typeof fetch
) {
  const target = await readFeedInstall(deps.db, corporationId, 'pops');
  if (!target) return;
  const book = deps.db.collection(BOOKS_COLLECTION).doc(String(corporationId));
  if ((await book.get()).get('active') !== true) return;
  const now = deps.now();
  const due = await book
    .collection(EXTRACTIONS)
    .where('chunkArrivalTime', '>=', new Date(now - POP_POST_WINDOW_MS).toISOString())
    .where('chunkArrivalTime', '<=', new Date(now).toISOString())
    .get();
  const pops = due.docs
    .flatMap((doc) => extractionOf(doc) ?? [])
    .filter((x) => !x.cancelledAt && (x.sourceCorporationId ?? corporationId) === corporationId)
    .slice(0, POPS_PER_CORPORATION);
  for (const x of pops) {
    const lines = target.install.features.popOre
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
        moon: await moonName(x.moonId, fetchImpl),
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
  let corporations = 0;
  for (const corporationId of await installedCorporationIds(deps.db)) {
    try {
      if (!(await readFeedInstall(deps.db, corporationId, 'pops'))) continue;
      corporations++;
      await postCorporationPops(deps, corporationId, fetchImpl);
    } catch (err) {
      deps.log('Discord pop post failed for a corporation', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { corporations };
}
