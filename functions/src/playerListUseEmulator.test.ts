import { afterAll, beforeEach, expect, it } from 'vitest';
import { BILLED_BY_COLLECTION, BOOKS_COLLECTION } from './corpTaxBook.js';
import { DISCORD_LINKS } from './discordInstallTypes.js';
import { PLAYERS_COLLECTION, PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import { playerListInUse, playerListUseOf } from './playerListUse.js';
import { PLAYER_LIST_PAGE_SIZE, runPurgeUnusedPlayerLists } from './purgeJobs.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const BOOK_CORP = 98000001;
const PLAIN_CORP = 98000002;
const NOW = Date.parse('2026-12-24T12:00:00Z');
const OLD = '2026-12-01T00:00:00.000Z';
const homes = new Map<number, number>();
const affiliations: AffiliationLookup = async (ids) =>
  new Map(
    ids.flatMap((id) => {
      const corporationId = homes.get(id);
      return corporationId ? [[id, { corporationId, allianceId: null }] as const] : [];
    })
  );

async function seedList(ids: number[], updatedAt = OLD) {
  const id = String(ids[0]);
  await db
    .collection(PLAYERS_COLLECTION)
    .doc(id)
    .set({ id, characterIds: ids, uids: [], updatedAt });
  for (const characterId of ids)
    await db
      .collection(PLAYER_CHARACTERS_COLLECTION)
      .doc(String(characterId))
      .set({ characterId, playerId: id, ownerHash: `h${characterId}`, provenAt: OLD });
}
const lists = async () =>
  (await db.collection(PLAYERS_COLLECTION).get()).docs.map((d) => Number(d.id)).sort();

emulatorSuite('who uses a list of Characters', () => {
  beforeEach(async () => {
    await clearEmulator();
    homes.clear();
    for (const id of [1, 2, 3, 4, 5, 6, 7]) homes.set(id, PLAIN_CORP);
    homes.set(1, BOOK_CORP);
    await db.collection(BOOKS_COLLECTION).doc(String(BOOK_CORP)).set({ active: true });
    await db.collection(BOOKS_COLLECTION).doc(String(PLAIN_CORP)).set({ srp: 1 });
    await db
      .collection(BILLED_BY_COLLECTION)
      .doc('char:2')
      .set({ books: { [BOOK_CORP]: 1 } });
    await db.collection(BILLED_BY_COLLECTION).doc('char:7').set({ ownerHash: 'h7' });
    await db.collection(DISCORD_LINKS).doc('g:3').set({ characterId: 3, ownerHash: 'h3' });
    await db
      .collection(DISCORD_LINKS)
      .doc('g:5')
      .set({ characterId: 5, ownerHash: 'h5', ownerChanged: true });
    await db
      .collection(BOOKS_COLLECTION)
      .doc(String(BOOK_CORP))
      .collection('miners')
      .doc('m')
      .set({ characterIds: [4, 99] });
  });
  afterAll(clearEmulator);

  it('counts a book corporation, a bill, a Discord link and an officer grouping', async () => {
    const use = await playerListUseOf({ db, affiliations }, [1, 2, 3, 4, 5, 6, 7, 8]);
    expect(Object.fromEntries(use)).toEqual({
      1: 'used',
      2: 'used',
      3: 'used',
      4: 'used',
      5: 'unused',
      6: 'unused',
      7: 'unused',
      8: 'unknown',
    });
  });

  it('counts a use by another Character of the same pilot, not of an old owner', async () => {
    await seedList([1, 6]);
    expect(await playerListInUse({ db, affiliations }, new Map([[6, 'h6']]))).toBe(true);
    expect(await playerListInUse({ db, affiliations }, new Map([[6, 'sold']]))).toBe(false);
  });

  it('deletes only old lists that nothing uses', async () => {
    await seedList([1, 6]);
    await seedList([5, 7]);
    await seedList([8]);
    homes.set(9, PLAIN_CORP);
    await seedList([9], new Date(NOW).toISOString());
    expect(await runPurgeUnusedPlayerLists(db, affiliations, NOW)).toEqual({
      deleted: 1,
      failed: 0,
    });
    expect(await lists()).toEqual([1, 8, 9]);
    const links = await db.collection(PLAYER_CHARACTERS_COLLECTION).get();
    expect(links.docs.map((d) => Number(d.id)).sort()).toEqual([1, 6, 8, 9]);
  });

  it('deletes nothing when EVE cannot be read', async () => {
    await seedList([5, 7]);
    const down: AffiliationLookup = () => Promise.reject(new Error('down'));
    expect(await runPurgeUnusedPlayerLists(db, down, NOW)).toEqual({ deleted: 0, failed: 1 });
    expect(await lists()).toEqual([5]);
  });

  it('reaches the second page, and one failing list does not stop the others', async () => {
    const ids = Array.from({ length: PLAYER_LIST_PAGE_SIZE + 5 }, (_, i) => 1000 + i);
    const batch = db.batch();
    for (const id of ids) {
      homes.set(id, PLAIN_CORP);
      const list = { id: String(id), characterIds: [id], uids: [], updatedAt: OLD };
      batch.set(db.collection(PLAYERS_COLLECTION).doc(String(id)), list);
    }
    await batch.commit();
    const flaky: AffiliationLookup = (asked) =>
      asked.includes(1001) ? Promise.reject(new Error('bad id')) : affiliations(asked);
    expect(await runPurgeUnusedPlayerLists(db, flaky, NOW)).toEqual({
      deleted: ids.length - 1,
      failed: 1,
    });
    expect(await lists()).toEqual([1001]);
  });

  it('deletes nothing while the Miner index is missing', async () => {
    await seedList([5, 7]);
    const noIndex = Object.assign(Object.create(db) as typeof db, {
      collectionGroup: () => {
        throw Object.assign(new Error('index'), { code: 9 });
      },
    });
    expect(await runPurgeUnusedPlayerLists(noIndex, affiliations, NOW)).toEqual({
      deleted: 0,
      failed: 1,
    });
    expect(await lists()).toEqual([5]);
  });
});
