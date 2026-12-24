import type { Firestore } from 'firebase-admin/firestore';
import { chunk, IN_QUERY_LIMIT } from './chunk.js';
import { BILLED_BY_COLLECTION, BOOKS_COLLECTION } from './corpTaxBook.js';
import { MINERS } from './corpTaxBookVersionKeys.js';
import { linkIsCurrent, type DiscordLink } from './discordLinkStore.js';
import { DISCORD_LINKS } from './discordInstallTypes.js';
import { isPlainRecord } from './guards.js';
import { playerCharacterIds } from './playerLayerStore.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { uidForCharacter } from './verifyEveToken.js';

export interface PlayerListUseDeps {
  db: Firestore;
  affiliations: AffiliationLookup;
}

export async function playerListUseOf(
  { db, affiliations }: PlayerListUseDeps,
  characterIds: readonly number[]
): Promise<Map<number, boolean>> {
  const use = new Map<number, boolean>();
  for (const part of chunk([...new Set(characterIds)], IN_QUERY_LIMIT)) {
    const [billed, linked, grouped] = await Promise.all([
      db.getAll(...part.map((id) => db.collection(BILLED_BY_COLLECTION).doc(uidForCharacter(id)))),
      db.collection(DISCORD_LINKS).where('characterId', 'in', part).get(),
      db.collectionGroup(MINERS).where('characterIds', 'array-contains-any', part).get(),
    ]);
    billed.forEach((snap, i) => {
      const books = snap.get('books') as unknown;
      if (isPlainRecord(books) && Object.keys(books).length > 0) use.set(part[i], true);
    });
    for (const doc of linked.docs) {
      const link = doc.data() as DiscordLink;
      if (linkIsCurrent(link)) use.set(link.characterId, true);
    }
    for (const doc of grouped.docs)
      for (const id of doc.get('characterIds') as number[])
        if (part.includes(id)) use.set(id, true);
  }

  const rest = [...new Set(characterIds)].filter((id) => !use.has(id));
  if (rest.length === 0) return use;
  const homes = await affiliations(rest);
  const corporationIds = [...new Set([...homes.values()].map((home) => home.corporationId))];
  if (corporationIds.length === 0) return use;
  const books = await db.getAll(
    ...corporationIds.map((id) => db.collection(BOOKS_COLLECTION).doc(String(id)))
  );
  const withBook = new Set(corporationIds.filter((_, i) => books[i].get('active') !== undefined));
  for (const [id, home] of homes) use.set(id, withBook.has(home.corporationId));
  return use;
}

export async function playerListInUse(
  deps: PlayerListUseDeps,
  proven: ReadonlyMap<number, string>
): Promise<boolean> {
  const held = await Promise.all(
    [...proven].map(([id, ownerHash]) => playerCharacterIds(deps.db, [id], ownerHash))
  );
  return [...(await playerListUseOf(deps, held.flat())).values()].includes(true);
}
