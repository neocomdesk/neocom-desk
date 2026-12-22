import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { characterAuth, createRulesEnv } from './testEnv';

let env: RulesTestEnvironment;
const PATHS = [
  'corps/98000001/discord/install',
  'discordGuilds/900000000000000001',
  'discordInstallClaims/ABCD2345',
  'discordLinks/900000000000000001:700000000000000001',
  'discordDms/dm1',
  'discordPosts/98000001_fleetop-op1',
  'discordKillFeed/98000001',
  'discordTimers/98000001_t1',
  'discordFeedStats/98000001',
];

beforeAll(async () => {
  env = await createRulesEnv();
});
afterAll(async () => {
  await env.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const path of PATHS) await setDoc(doc(ctx.firestore(), path), { corporationId: 98000001 });
    await setDoc(doc(ctx.firestore(), 'corps/98000001/srpOfficers/char:1'), {
      canEdit: true,
      isDirector: true,
      ownerHash: 'h',
      expiresAt: Date.now() + 3_600_000,
    });
  });
});

describe('Discord install rules', () => {
  it.each(PATHS)('denies every client read and write of %s, officers included', async (path) => {
    const officer = characterAuth(env, 1, 'h').firestore();
    const stranger = characterAuth(env, 2, 'h').firestore();
    const anonymous = env.unauthenticatedContext().firestore();
    for (const db of [officer, stranger, anonymous]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), { corporationId: 1 }));
      await assertFails(deleteDoc(doc(db, path)));
    }
  });
});
