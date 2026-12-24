import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { characterAuth, createRulesEnv } from './testEnv';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await createRulesEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'characters/char:1/plans/p1'), {
      ownerHash: 'hash-a',
      name: 'plan',
    });
  });
});

describe('characters/{uid}/plans', () => {
  it('lets the owner with a matching ownerHash read and write', async () => {
    const db = characterAuth(env, 1, 'hash-a').firestore();
    await assertSucceeds(getDoc(doc(db, 'characters/char:1/plans/p1')));
    await assertSucceeds(
      setDoc(doc(db, 'characters/char:1/plans/p2'), { ownerHash: 'hash-a', name: 'two' })
    );
  });

  it('denies another character', async () => {
    const db = characterAuth(env, 2, 'hash-b').firestore();
    await assertFails(getDoc(doc(db, 'characters/char:1/plans/p1')));
  });

  it('denies unauthenticated reads', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'characters/char:1/plans/p1')));
  });

  it('hides a doc from a new owner (stale ownerHash) on get but not list', async () => {
    const db = characterAuth(env, 1, 'hash-new').firestore();
    await assertFails(getDoc(doc(db, 'characters/char:1/plans/p1')));
    await assertSucceeds(
      getDocs(
        query(collection(db, 'characters/char:1/plans'), where('ownerHash', '==', 'hash-new'))
      )
    );
  });

  it('denies writes stamped with someone else’s ownerHash', async () => {
    const db = characterAuth(env, 1, 'hash-a').firestore();
    await assertFails(
      setDoc(doc(db, 'characters/char:1/plans/p3'), { ownerHash: 'forged', name: 'x' })
    );
  });
});

describe('characters/{uid} change marker', () => {
  const owner = () => characterAuth(env, 1, 'hash-a').firestore();
  const parent = (db: ReturnType<typeof owner>, uid = 'char:1') => doc(db, `characters/${uid}`);

  it('lets the owner create the marker alone and read it back', async () => {
    await assertSucceeds(setDoc(parent(owner()), { syncVersion: increment(0) }, { merge: true }));
    await assertSucceeds(getDoc(parent(owner())));
  });

  it('lets the owner bump it beside the heartbeat, in either order', async () => {
    await assertSucceeds(setDoc(parent(owner()), { lastSyncedAt: 5 }, { merge: true }));
    await assertSucceeds(setDoc(parent(owner()), { syncVersion: increment(1) }, { merge: true }));
    await assertSucceeds(setDoc(parent(owner()), { lastSyncedAt: 6 }, { merge: true }));
  });

  it('refuses a marker that is not a whole number', async () => {
    await assertFails(setDoc(parent(owner()), { syncVersion: 'later' }, { merge: true }));
    await assertFails(setDoc(parent(owner()), { syncVersion: 1.5 }, { merge: true }));
  });

  it('refuses any other field on the parent doc', async () => {
    await assertFails(setDoc(parent(owner()), { syncVersion: 1, extra: true }, { merge: true }));
  });

  it("refuses another uid's marker, read or write", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'characters/char:2'), { syncVersion: 3 });
    });
    await assertFails(getDoc(parent(owner(), 'char:2')));
    await assertFails(setDoc(parent(owner(), 'char:2'), { syncVersion: 4 }, { merge: true }));
  });

  it('refuses an anonymous read or write', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(parent(anon)));
    await assertFails(setDoc(parent(anon), { syncVersion: 1 }, { merge: true }));
  });
});

describe('characters/{uid} sync opt-out', () => {
  const owner = () => characterAuth(env, 1, 'hash-a').firestore();
  const choose = (groups: Record<string, unknown>, ownerHash = 'hash-a') =>
    setDoc(
      doc(owner(), 'characters/char:1'),
      { syncChoice: { ownerHash, groups } },
      { mergeFields: ['syncChoice'] }
    );
  const plan = () => doc(owner(), 'characters/char:1/plans/p1');
  const fitting = () => doc(owner(), 'characters/char:1/fittings/f1');
  const body = { ownerHash: 'hash-a', name: 'x' };

  it('refuses creates and updates for a group that is off, and allows its deletion', async () => {
    await assertSucceeds(choose({ skillPlans: { off: true, at: 1 } }));
    await assertFails(setDoc(plan(), body));
    await assertFails(setDoc(doc(owner(), 'characters/char:1/plans/p2'), body));
    await assertSucceeds(setDoc(fitting(), body));
    await assertSucceeds(deleteDoc(plan()));
  });

  it('refuses every group when all sync is off, but keeps the heartbeat', async () => {
    await assertSucceeds(choose({ all: { off: true, at: 1 } }));
    await assertFails(setDoc(fitting(), body));
    await assertSucceeds(
      setDoc(doc(owner(), 'characters/char:1'), { lastSyncedAt: 9 }, { merge: true })
    );
  });

  it('takes writes again once the group is on', async () => {
    await assertSucceeds(choose({ all: { off: true, at: 1 } }));
    await assertSucceeds(choose({ all: { off: false, at: 2 } }));
    await assertSucceeds(setDoc(plan(), body));
  });

  it('takes writes beside a heartbeat with no choice', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'characters/char:1'), { lastSyncedAt: 9 }));
    await assertSucceeds(setDoc(plan(), body));
  });

  it("ignores an earlier owner's choice", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'characters/char:1'), {
        syncChoice: { ownerHash: 'seller', groups: { all: { off: true, at: 1 } } },
      });
    });
    await assertSucceeds(setDoc(fitting(), body));
  });

  it('refuses a choice stamped by another owner, but keeps the heartbeat over one', async () => {
    await assertFails(choose({ all: { off: true, at: 1 } }, 'forged'));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'characters/char:1'), {
        syncChoice: { ownerHash: 'seller', groups: {} },
      });
    });
    await assertSucceeds(
      setDoc(doc(owner(), 'characters/char:1'), { lastSyncedAt: 9 }, { merge: true })
    );
  });

  it('refuses a choice of the wrong shape', async () => {
    await assertFails(
      setDoc(doc(owner(), 'characters/char:1'), { syncChoice: 'off' }, { merge: true })
    );
    await assertFails(
      setDoc(doc(owner(), 'characters/char:1'), { syncChoice: { extra: 1 } }, { merge: true })
    );
  });
});
