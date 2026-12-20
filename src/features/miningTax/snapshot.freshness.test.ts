import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { pullCursorKey } from '@/sync/localBookkeeping';
import { CURRENT_WINDOW_MS, markCurrent, resetCurrent } from '@/sync/freshness';
import { seedCharacter } from '@/test/seed';
import { loadMoonMiningTaxSnapshot } from './snapshot';
import { REWRITE_COLLECTIONS } from './syncReadiness';

const MOON_ORE = 45490;

vi.mock('@/sde/loadSde', () => ({
  loadMoonOreTypeIds: vi.fn(async () => [MOON_ORE]),
  loadOreAndIceTypeIds: vi.fn(async () => [MOON_ORE]),
}));
vi.mock('@/sync', () => ({ scheduleSync: vi.fn() }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));

const CHAR_A = 1;
const CHAR_B = 2;

async function seedGrownRecord(characterId: number, id: string): Promise<void> {
  await seedCharacter(characterId, `Pilot ${id}`);
  await db.esiCache.put({
    characterId,
    key: 'miningTax:ledger',
    value: [{ date: '2026-09-04', quantity: 150, solar_system_id: 1, type_id: MOON_ORE }],
    fetchedAt: 1,
  });
  await db.miningTaxAssignments.put({
    id,
    characterId,
    date: '2026-09-04',
    solarSystemId: 1,
    payeeId: 'p',
    oreLines: [{ typeId: MOON_ORE, quantity: 100 }],
    taxPct: 10,
    estimatedValue: 1000,
    taxOwed: 100,
    status: 'outstanding',
    updatedAt: 1,
  });
  await db.settings.put({
    key: pullCursorKey(characterId, 'miningTaxPaymentLinks'),
    value: { high: 1, fullAt: 1 },
  });
}

const marksAlreadyRead = () => db.settings.put({ key: 'miningTaxPaidMarksRead', value: true });

const stored = async (id: string) => (await db.miningTaxAssignments.get(id))?.updatedAt;

beforeEach(async () => {
  resetCurrent();
  await db.characters.clear();
  await db.esiCache.clear();
  await db.payees.clear();
  await db.miningTaxAssignments.clear();
  await db.miningTaxPaymentLinks.clear();
  await db.settings.clear();
});

describe('rewrites wait for a recent pull', () => {
  it('leaves records alone when only an old pull cursor exists', async () => {
    await seedGrownRecord(CHAR_A, 'a1');

    const snapshot = await loadMoonMiningTaxSnapshot();

    expect(await stored('a1')).toBe(1);
    expect(snapshot.awaitingSync).toEqual([CHAR_A]);
  });

  it('leaves records alone once the confirmation has gone stale', async () => {
    await seedGrownRecord(CHAR_A, 'a1');
    markCurrent(CHAR_A, REWRITE_COLLECTIONS, Date.now() - CURRENT_WINDOW_MS - 1);

    await loadMoonMiningTaxSnapshot();

    expect(await stored('a1')).toBe(1);
  });

  it('keeps a paid mark unread until its character is current', async () => {
    await seedGrownRecord(CHAR_A, 'a1');
    await seedGrownRecord(CHAR_B, 'b1');
    await db.miningTaxAssignments.update('b1', { status: 'paid' });
    markCurrent(CHAR_A, REWRITE_COLLECTIONS);

    await loadMoonMiningTaxSnapshot();

    expect(await db.miningTaxAssignments.get('b1')).toMatchObject({ status: 'paid', updatedAt: 1 });
    expect(await db.settings.get('miningTaxPaidMarksRead')).toBeUndefined();
  });

  it('shows a legacy payee system without writing it until the pull lands', async () => {
    await seedGrownRecord(CHAR_A, 'a1');
    await db.payees.put({
      id: 'p',
      characterId: CHAR_A,
      name: 'Payee',
      defaultTaxPct: 10,
      systemId: 1,
      updatedAt: 1,
    });

    const snapshot = await loadMoonMiningTaxSnapshot();

    expect(snapshot.payeesByCharacter.get(CHAR_A)?.[0].defaultSystems).toHaveLength(1);
    expect((await db.payees.get('p'))?.updatedAt).toBe(1);
  });

  it('rewrites nothing before old paid marks can be read', async () => {
    await seedGrownRecord(CHAR_A, 'a1');
    await seedGrownRecord(CHAR_B, 'b1');
    markCurrent(CHAR_A, REWRITE_COLLECTIONS);

    await loadMoonMiningTaxSnapshot();

    expect(await stored('a1')).toBe(1);
  });

  it('rewrites only the characters confirmed current', async () => {
    await marksAlreadyRead();
    await seedGrownRecord(CHAR_A, 'a1');
    await seedGrownRecord(CHAR_B, 'b1');
    markCurrent(CHAR_A, REWRITE_COLLECTIONS);

    const snapshot = await loadMoonMiningTaxSnapshot();

    expect(await stored('a1')).toBeGreaterThan(1);
    expect(await stored('b1')).toBe(1);
    expect(snapshot.awaitingSync).toEqual([CHAR_B]);
  });
});
