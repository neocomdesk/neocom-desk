import type { Firestore } from 'firebase-admin/firestore';
import { chunk, IN_QUERY_LIMIT } from './chunk.js';
import { BILLED_BY_COLLECTION } from './corpTaxBook.js';
import { activeBook } from './corpTaxBookStore.js';
import { MINERS } from './corpTaxBookVersionKeys.js';
import { linkIsCurrent } from './discordDmAccounts.js';
import type { DiscordLink } from './discordLinkStore.js';
import { DISCORD_LINKS } from './discordInstallTypes.js';
import { isPlainRecord } from './guards.js';
import { playerCharacterIds } from './playerLayerStore.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { uidForCharacter } from './verifyEveToken.js';

export type ListUse = 'used' | 'unused' | 'unknown';

export interface PlayerListUseDeps {
  db: Firestore;
  affiliations: AffiliationLookup;
}

export async function playerListUseOf(
  { db, affiliations }: PlayerListUseDeps,
  characterIds: readonly number[]
): Promise<Map<number, ListUse>> {
  const use = new Map<number, ListUse>(characterIds.map((id) => [id, 'unknown']));
  for (const part of chunk([...use.keys()], IN_QUERY_LIMIT)) {
    const [billed, linked, grouped] = await Promise.all([
      db.getAll(...part.map((id) => db.collection(BILLED_BY_COLLECTION).doc(uidForCharacter(id)))),
      db.collection(DISCORD_LINKS).where('characterId', 'in', part).get(),
      db.collectionGroup(MINERS).where('characterIds', 'array-contains-any', part).get(),
    ]);
    billed.forEach((snap, i) => {
      const books = snap.get('books') as unknown;
      if (isPlainRecord(books) && Object.keys(books).length > 0) use.set(part[i], 'used');
    });
    for (const doc of linked.docs) {
      const link = doc.data() as DiscordLink;
      if (linkIsCurrent(link)) use.set(link.characterId, 'used');
    }
    for (const doc of grouped.docs)
      for (const id of doc.get('characterIds') as number[])
        if (part.includes(id)) use.set(id, 'used');
  }

  const rest = [...use.keys()].filter((id) => use.get(id) !== 'used');
  if (rest.length === 0) return use;
  const homes = await affiliations(rest);
  const books = new Map(
    await Promise.all(
      [...new Set([...homes.values()].map((home) => home.corporationId))].map(
        async (id) => [id, await activeBook(db, id)] as const
      )
    )
  );
  for (const [id, home] of homes) use.set(id, books.get(home.corporationId) ? 'used' : 'unused');
  return use;
}

export async function playerListInUse(
  deps: PlayerListUseDeps,
  proven: ReadonlyMap<number, string>
): Promise<boolean> {
  const held = await Promise.all(
    [...proven].map(([id, ownerHash]) => playerCharacterIds(deps.db, [id], ownerHash))
  );
  return [...(await playerListUseOf(deps, held.flat())).values()].includes('used');
}
