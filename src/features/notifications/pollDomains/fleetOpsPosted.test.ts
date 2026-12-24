import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { headerOf, type FleetOpRecord } from '@/engine/fleets/sync';
import { opFixture } from '@/engine/fleets/testOps';
import type { FleetPostedSnapshot, PostedList } from '@/engine/fleets/postedAlert';
import { DEFAULT_NOTIFICATION_PREFERENCES, useNotificationPreferences } from '../preferences';
import { seedCharacter } from '@/test/seed';

const canFlyAny = vi.hoisted(() => vi.fn());
const affiliations = vi.hoisted(() => vi.fn());
const communities = vi.hoisted(() => vi.fn());
vi.mock('@/features/fleets/fleetFits', () => ({ canFlyAny }));
vi.mock('@/features/character/affiliations', () => ({ resolveAffiliations: affiliations }));
vi.mock('@/features/communities/communityStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/communities/communityStore')>()),
  loadMyCommunitiesCached: communities,
}));

import { fleetOpsPostedDomain } from './fleetOpsPosted';

const PULLED = Date.now() - 60_000;
const audience = (kind: 'corp' | 'alliance' | 'community', id: string) => ({ kind, id, name: id });
let stamp = PULLED + 1000;

const op = (id: string, patch: Partial<FleetOpRecord> = {}): FleetOpRecord => {
  const made = opFixture({
    id,
    name: id,
    characterId: 9,
    bossId: 9,
    startsAt: Date.now() + 3_600_000,
    audience: audience('corp', '98000001'),
    ...patch,
  });
  return {
    ...made,
    server: {
      updatedAt: 1,
      headerStamp: ++stamp,
      postedAt: stamp,
      header: headerOf(made),
      signUps: [],
      waiting: [],
      lastReadAt: null,
    },
  };
};

const pulledBy = (...characterIds: number[]) =>
  db.settings.put({ key: 'fleetSync.pulled', value: { listedAt: PULLED, characterIds } });
const load = async () => (await fleetOpsPostedDomain.load(1)) as PostedList[] | null;
const wanted = async () =>
  (await load())?.[0]?.ops.filter((entry) => entry.wanted).map((entry) => entry.opId);

beforeEach(async () => {
  await db.fleetOps.clear();
  await db.settings.clear();
  await db.characters.clear();
  await seedCharacter(1);
  await useNotificationPreferences.getState().setValue(DEFAULT_NOTIFICATION_PREFERENCES);
  await pulledBy(1);
  canFlyAny.mockReset().mockResolvedValue(true);
  communities.mockReset().mockResolvedValue([{ id: 'c1', name: 'Wing' }]);
  affiliations
    .mockReset()
    .mockResolvedValue(new Map([[1, { corporation_id: 98000001, alliance_id: 99000001 }]]));
});

describe('the posted Fleet op list', () => {
  it('waits for a download that asked for this Character', async () => {
    await pulledBy(2);
    expect(await load()).toBeNull();
  });

  it('wants corp and Community ops by default, not alliance ones or other groups', async () => {
    await db.fleetOps.bulkPut([
      op('corp'),
      op('community', { audience: audience('community', 'c1') }),
      op('alliance', { audience: audience('alliance', '99000001') }),
      op('elsewhere', { audience: audience('corp', '98000002') }),
      op('mine', { characterId: 1 }),
    ]);
    expect((await wanted())?.sort()).toEqual(['community', 'corp']);
    expect((await load())![0]!.ops.map((entry) => entry.opId)).toContain('alliance');
  });

  it('skips a poll when the groups can’t be read, rather than forgetting ops', async () => {
    await db.fleetOps.bulkPut([op('community', { audience: audience('community', 'c1') })]);
    communities.mockRejectedValue(new Error('offline'));
    expect(await load()).toBeNull();
  });

  it('asks for a ship the pilot can fly only while that is chosen', async () => {
    canFlyAny.mockResolvedValue(false);
    await db.fleetOps.bulkPut([op('hard')]);
    expect(await wanted()).toEqual([]);
    await useNotificationPreferences.getState().setValue({
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      fleetOpPosted: { audiences: ['corp'], types: ['combat'], flyableOnly: false },
    });
    expect(await wanted()).toEqual(['hard']);
  });

  it('still wants an op whose skills can’t be read, and asks again next time', async () => {
    canFlyAny.mockResolvedValueOnce(null).mockResolvedValueOnce(false).mockResolvedValue(true);
    await db.fleetOps.bulkPut([op('unsure')]);
    expect(await wanted()).toEqual(['unsure']);
    expect(await wanted()).toEqual([]);
    expect(await wanted()).toEqual(['unsure']);
    expect(await wanted()).toEqual(['unsure']);
    expect(canFlyAny).toHaveBeenCalledTimes(3);
  });

  it('alerts with the op’s name, type and start', async () => {
    const empty = fleetOpsPostedDomain.toSnapshot((await load())!, 1) as FleetPostedSnapshot;
    await db.fleetOps.bulkPut([op('Tama roam')]);
    const next = fleetOpsPostedDomain.toSnapshot((await load())!, 2);
    const [fire] = fleetOpsPostedDomain.diff(1, empty, next, new Set(['fleetOpPosted'] as const));
    const copy = await fleetOpsPostedDomain.render(fire!, 'Pilot 1');
    expect(copy.title).toBe('Fleet op posted');
    expect(copy.body).toMatch(/^Tama roam\nCombat · .*\d/);
  });
});
