import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDoc, getDocs, setDoc } from 'firebase/firestore/lite';
import { db, type NotificationFeedRecord } from '@/db';
import { collectionsPulled } from '@/features/miningTax/syncReadiness';
import { clearCharacterSyncBookkeeping } from './localBookkeeping';
import {
  getSyncStatus,
  haltSync,
  resetSyncHalt,
  setSyncedSetting,
  syncAllCharacters,
  triggerSync,
} from './planSync';
import { charactersAwaitingDeletion, readSyncChoice, writeSyncChoice } from './syncChoiceStore';
import { hasPendingSync } from './status';
import { ensureSignedIn } from './syncAuth';
import type { SyncChoiceKey } from './syncChoice';
import { FULL_RECORDS } from './syncedCollectionFixtures';

type DocData = Record<string, unknown>;
interface Ref {
  path: string;
  id: string;
}
interface Target {
  path: string;
  filters?: { field: string; op: string; value: unknown }[];
}

const fake = vi.hoisted(() => ({ store: new Map<string, Map<string, DocData>>() }));

vi.mock('firebase/firestore/lite', () => {
  const read = (ref: Ref) => fake.store.get(ref.path)?.get(ref.id);
  return {
    collection: (_db: unknown, ...segments: string[]) => ({ path: segments.join('/') }),
    doc: (parent: { path?: string }, ...rest: string[]): Ref =>
      parent.path === undefined
        ? { path: rest.slice(0, -1).join('/'), id: rest[rest.length - 1] }
        : { path: parent.path, id: rest[0] },
    query: (target: Target, ...filters: Target['filters'] & object) => ({ ...target, filters }),
    where: (field: string, op: string, value: unknown) => ({ field, op, value }),
    increment: (by: number) => ({ by }),
    getDoc: vi.fn(async (ref: Ref) => ({
      exists: () => read(ref) !== undefined,
      data: () => read(ref),
    })),
    getDocs: vi.fn(async (target: Target) => ({
      docs: [...(fake.store.get(target.path)?.entries() ?? [])]
        .filter(([, d]) =>
          (target.filters ?? []).every((f) =>
            f.op === '==' ? d[f.field] === f.value : (d[f.field] as number) > (f.value as number)
          )
        )
        .map(([id, d]) => ({ id, data: () => d })),
    })),
    setDoc: vi.fn(
      async (ref: Ref, data: DocData, options?: { merge?: boolean; mergeFields?: string[] }) => {
        const col = fake.store.get(ref.path) ?? new Map<string, DocData>();
        fake.store.set(ref.path, col);
        const before = options ? (col.get(ref.id) ?? {}) : {};
        const next = Object.fromEntries(
          Object.entries(data).map(([key, value]) => {
            const by = (value as { by?: number } | null)?.by;
            return [key, by === undefined ? value : ((before[key] as number) ?? 0) + by];
          })
        );
        col.set(ref.id, { ...before, ...next });
      }
    ),
    deleteDoc: async (ref: Ref) => void fake.store.get(ref.path)?.delete(ref.id),
  };
});
vi.mock('@/observability/reportFailure', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/observability/reportFailure')>()),
  reportFailure: vi.fn(),
}));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));
vi.mock('./firebaseApp', () => ({ getSyncFirestore: () => ({}) }));
vi.mock('./syncAuth', () => ({
  ensureSignedIn: vi.fn(async (characterId: number) => `char:${characterId}`),
  confirmOwnership: vi.fn(async () => true),
  uidForCharacter: (characterId: number) => `char:${characterId}`,
}));

const remote = (name: string, characterId = 1) =>
  [...(fake.store.get(`characters/char:${characterId}/${name}`)?.keys() ?? [])].sort();
const parent = (characterId = 1) => fake.store.get('characters')?.get(`char:${characterId}`);

const plan = (id: string, updatedAt = 100, characterId = 1) => ({
  ...FULL_RECORDS.skillPlans,
  id,
  characterId,
  updatedAt,
});
const fitting = (id: string) => ({ ...FULL_RECORDS.fittings, id, characterId: 1 });
const alert = (id: string): NotificationFeedRecord => ({
  id,
  characterId: 1,
  eventId: 'mail',
  title: 't',
  body: 'b',
  firedAt: Date.now() - 1000,
});

async function setSyncChoice(key: SyncChoiceKey, off: boolean): Promise<void> {
  await writeSyncChoice(key, off);
  await syncAllCharacters();
}

async function asOtherDevice(): Promise<() => Promise<void>> {
  const tables = db.tables;
  const saved = await Promise.all(tables.map(async (t) => ({ t, rows: await t.toArray() })));
  await Promise.all(tables.map((t) => t.clear()));
  await db.characters.put({ characterId: 1, name: 'Pilot', ownerHash: 'h', addedAt: 1 });
  return async () => {
    await Promise.all(tables.map((t) => t.clear()));
    for (const { t, rows } of saved) await t.bulkPut(rows);
  };
}

beforeEach(async () => {
  await haltSync();
  resetSyncHalt();
  fake.store.clear();
  vi.mocked(ensureSignedIn).mockImplementation(async (id) => `char:${id}`);
  await Promise.all(db.tables.map((table) => table.clear()));
  await db.characters.put({ characterId: 1, name: 'Pilot', ownerHash: 'h', addedAt: 1 });
  await db.skillPlans.put(plan('p1'));
  await db.fittings.put(fitting('f1'));
  await db.notificationFeed.put(alert('a1'));
  await setSyncedSetting('sync.marketHub', 'jita');
  await triggerSync(1);
});

afterEach(() => vi.clearAllMocks());

describe('turning a group off', () => {
  it('deletes its server copy, keeps the local rows and leaves other groups syncing', async () => {
    expect(remote('plans')).toEqual(['p1']);
    await setSyncChoice('skillPlans', true);
    await db.skillPlans.put(plan('p2'));
    await db.fittings.put({ ...fitting('f2'), updatedAt: Date.now() });
    await triggerSync(1);
    expect(remote('plans')).toEqual([]);
    expect(remote('fittings')).toEqual(['f1', 'f2']);
    expect(await db.skillPlans.count()).toBe(2);
    expect(await charactersAwaitingDeletion()).toEqual([]);
  });

  it('records the choice on the server before it deletes anything', async () => {
    await setSyncChoice('skillPlans', true);
    expect(parent()?.syncChoice).toMatchObject({
      ownerHash: 'h',
      groups: { skillPlans: { off: true } },
    });
  });

  it('counts the group as settled, so nothing waits for a pull that never comes', async () => {
    await setSyncChoice('miningTax', true);
    expect(await collectionsPulled([1], ['miningTaxAssignments'])).toBe(true);
  });

  it('covers every Character on the device', async () => {
    await db.characters.put({ characterId: 2, name: 'Alt', ownerHash: 'h2', addedAt: 2 });
    await db.skillPlans.put(plan('alt', 100, 2));
    await triggerSync(2);
    expect(remote('plans', 2)).toEqual(['alt']);
    await setSyncChoice('skillPlans', true);
    expect(remote('plans', 2)).toEqual([]);
  });
});

describe('all sync off', () => {
  it('leaves nothing but the choice and the last-synced date', async () => {
    await setSyncChoice('all', true);
    const left = [...fake.store].filter(([path, docs]) => path !== 'characters' && docs.size > 0);
    expect(left).toEqual([]);
    expect(Object.keys(parent() ?? {}).sort()).toEqual([
      'lastSyncedAt',
      'syncChoice',
      'syncVersion',
    ]);
  });

  it('still stamps the last-synced date a day later', async () => {
    await setSyncChoice('all', true);
    const before = parent()?.lastSyncedAt as number;
    const later = Date.now() + 25 * 60 * 60 * 1000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    await triggerSync(1);
    clock.mockRestore();
    expect(parent()?.lastSyncedAt).toBe(later);
    expect(later).toBeGreaterThan(before);
  });
});

describe('another device', () => {
  it('follows the choice without uploading or losing its own rows', async () => {
    await setSyncChoice('skillPlans', true);
    const back = await asOtherDevice();
    await db.skillPlans.put(plan('other'));
    await triggerSync(1);
    expect(remote('plans')).toEqual([]);
    expect(await db.skillPlans.count()).toBe(1);
    expect((await readSyncChoice()).skillPlans?.off).toBe(true);
    await back();
  });

  it('uploads its old rows after an off and on it never saw', async () => {
    await db.skillPlans.put(plan('old', 50));
    await db.settings.where('key').startsWith('sync.__pullCursor.1.plans').delete();
    await triggerSync(1);
    const phoneRows = await db.skillPlans.toArray();
    const phoneSettings = await db.settings.toArray();

    await setSyncChoice('skillPlans', true);
    await setSyncChoice('skillPlans', false);
    await db.skillPlans.clear();
    fake.store.get('characters/char:1/plans')?.clear();
    await db.settings.clear();
    await db.skillPlans.bulkPut(phoneRows);
    await db.settings.bulkPut(phoneSettings);

    await triggerSync(1);
    expect(remote('plans')).toEqual(['old', 'p1']);
  });

  it('brings a new device’s local choice to a server that forgot it', async () => {
    await setSyncChoice('all', true);
    fake.store.clear();
    await triggerSync(1);
    expect(parent()?.syncChoice).toMatchObject({ groups: { all: { off: true } } });
    expect(remote('plans')).toEqual([]);
  });
});

describe('races', () => {
  it('uploads again when another device turned the group on during the deletion', async () => {
    const list = vi.mocked(getDocs).getMockImplementation()!;
    vi.mocked(getDocs).mockImplementationOnce(async (target) => {
      const docs = await list(target);
      const at = Date.now() + 5;
      const stored = parent()?.syncChoice as { ownerHash: string };
      fake.store.get('characters')?.set('char:1', {
        ...parent(),
        syncChoice: { ...stored, groups: { skillPlans: { off: false, at } } },
      });
      return docs;
    });
    const before = Date.now() + 5;
    await setSyncChoice('skillPlans', true);
    expect(remote('plans')).toEqual(['p1']);
    const choice = parent()?.syncChoice as { groups: { skillPlans: { off: boolean; at: number } } };
    expect(choice.groups.skillPlans.off).toBe(false);
    expect(choice.groups.skillPlans.at).toBeGreaterThan(before);
  });

  it('syncs the other Characters when one of them brings in a new choice', async () => {
    await db.characters.put({ characterId: 2, name: 'Alt', ownerHash: 'h2', addedAt: 2 });
    await db.skillPlans.put(plan('alt', 100, 2));
    await triggerSync(2);
    fake.store.get('characters')?.set('char:1', {
      ...parent(),
      syncChoice: { ownerHash: 'h', groups: { skillPlans: { off: true, at: Date.now() } } },
    });
    await triggerSync(1);
    expect(hasPendingSync(2)).toBe(true);
    await triggerSync(2);
    expect(remote('plans', 2)).toEqual([]);
  });
});

describe('turning a group on again', () => {
  it('uploads every local row, alerts included', async () => {
    await setSyncChoice('all', true);
    await setSyncChoice('all', false);
    expect(remote('plans')).toEqual(['p1']);
    expect(remote('fittings')).toEqual(['f1']);
    expect(remote('notificationFeed')).toEqual(['a1']);
    expect(remote('settings')).toEqual(['sync.marketHub']);
  });
});

describe('a deletion that cannot run', () => {
  it('names the Character, then finishes when it can sign in', async () => {
    vi.mocked(ensureSignedIn).mockRejectedValue(new Error('login expired'));
    await setSyncChoice('skillPlans', true);
    expect(remote('plans')).toEqual(['p1']);
    expect(await charactersAwaitingDeletion()).toEqual([1]);
    vi.mocked(ensureSignedIn).mockImplementation(async (id) => `char:${id}`);
    await triggerSync(1);
    expect(remote('plans')).toEqual([]);
    expect(await charactersAwaitingDeletion()).toEqual([]);
  });

  it('fails the pass when the server cannot be read, so nothing looks done', async () => {
    vi.mocked(getDoc).mockRejectedValueOnce(new Error('offline'));
    await setSyncChoice('skillPlans', true);
    expect(getSyncStatus(1).state).toBe('error');
    expect(await charactersAwaitingDeletion()).toEqual([1]);
  });

  it('deletes nothing while the server has not taken the choice', async () => {
    vi.mocked(setDoc).mockRejectedValueOnce(new Error('offline'));
    await setSyncChoice('skillPlans', true);
    expect(remote('plans')).toEqual(['p1']);
    expect(getSyncStatus(1).state).toBe('error');
    expect(await charactersAwaitingDeletion()).toEqual([1]);
  });
});

it('ignores a choice left by a Character’s earlier owner', async () => {
  fake.store.get('characters')?.set('char:1', {
    syncChoice: { ownerHash: 'seller', groups: { all: { off: true, at: 9e15 } } },
  });
  await triggerSync(1);
  expect(await readSyncChoice()).toEqual({});
  expect(remote('plans')).toEqual(['p1']);
});

it('applies the choice again to a Character removed and added back', async () => {
  await setSyncChoice('skillPlans', true);
  await clearCharacterSyncBookkeeping(1);
  fake.store.set('characters/char:1/plans', new Map([['stray', plan('stray') as DocData]]));
  await triggerSync(1);
  expect(remote('plans')).toEqual([]);
});
