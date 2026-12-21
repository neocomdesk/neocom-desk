import { afterAll, beforeEach, expect, it } from 'vitest';
import { DEFAULT_DISCORD_FEATURES, type DiscordInstall } from './discordInstallModel.js';
import { DISCORD_DMS, queueLateNoticeDm, queueSrpDm } from './discordDmQueue.js';
import { DM_GAP_MS, DM_STALE_MS, runDiscordDms } from './discordDms.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { DiscordApiError } from './discordRest.js';
import type { SrpClaimOutcome } from './srpOfficer.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const APP = {
  id: '1584309525375094886',
  publicKey: 'k',
  botToken: 't',
  appUrl: 'https://dev.neocomdesk.com',
};
const GUILD = '900000000000000001';
const USER = '700000000000000001';
const DM_CHANNEL = '810000000000000001';
const T0 = Date.parse('2026-12-20T12:00:00Z');
const MAIN = 10;
const ALT = 11;

const calls: { method: string; path: string; body?: unknown }[] = [];
const sleeps: number[] = [];
let refuse: DiscordApiError | null = null;

const deps = (): DiscordFeedDeps => ({
  db,
  now: () => T0,
  apps: [APP],
  affiliations: async () => new Map(),
  log: () => undefined,
  sleep: async (ms) => {
    sleeps.push(ms);
  },
  rest: async (_app, method, path, body) => {
    calls.push({ method, path, body });
    if (refuse && path.startsWith('/channels/')) throw refuse;
    return path === '/users/@me/channels' ? { id: DM_CHANNEL } : {};
  },
});

const install: DiscordInstall = {
  guildId: GUILD,
  applicationId: APP.id,
  corporationId: CORP,
  channels: {},
  roles: {},
  features: DEFAULT_DISCORD_FEATURES,
  startedBy: { characterId: 2, name: 'D' },
  connectedByDiscordUserId: USER,
  connectedAt: T0,
  updatedAt: T0,
};

async function linkMain(dmOff?: Record<string, boolean>) {
  await db.doc(`discordLinks/${GUILD}:${USER}`).set({
    guildId: GUILD,
    discordUserId: USER,
    characterId: MAIN,
    ownerHash: 'h',
    role: 'corpMember',
    linkedAt: T0,
    ...(dmOff ? { dmOff } : {}),
  });
}

const notice = (id: string, characterIds = [ALT]) => ({
  id,
  kind: 'late' as const,
  characterIds,
  names: { corporationName: 'Mining Co' },
});

const queueNotice = (id: string, characterIds?: number[], at = T0) =>
  db.runTransaction(async (tx) =>
    queueLateNoticeDm(tx, db, CORP, notice(id, characterIds), `/corp-tax-book/verify/${id}`, at)
  );

const outcome = (state: SrpClaimOutcome['state']): SrpClaimOutcome => ({
  killmailId: 555,
  state,
  characterId: ALT,
  characterName: 'Alt',
  amount: 2_000_000,
});

const dmTexts = () =>
  calls
    .filter((c) => c.path === `/channels/${DM_CHANNEL}/messages`)
    .map((c) => (c.body as { content: string }).content);

emulatorSuite('Discord DMs (emulator)', () => {
  afterAll(clearEmulator);
  beforeEach(async () => {
    await clearEmulator();
    calls.length = 0;
    sleeps.length = 0;
    refuse = null;
    await db.doc(`corps/${CORP}/discord/install`).set(install);
    await db.doc(`discordGuilds/${GUILD}`).set({ corporationId: CORP, applicationId: APP.id });
    await db
      .doc(`playerCharacters/${MAIN}`)
      .set({ characterId: MAIN, playerId: 'p1', ownerHash: 'h' });
    await db
      .doc(`playerCharacters/${ALT}`)
      .set({ characterId: ALT, playerId: 'p1', ownerHash: 'h' });
    await db.doc('players/p1').set({ id: 'p1', characterIds: [MAIN, ALT] });
  });

  it("DMs a Late notice to the Discord account linked to the Miner's main, once, spaced out", async () => {
    await linkMain();
    await queueNotice('n1');
    await queueNotice('n2');
    const summary = await runDiscordDms(deps());
    expect(summary).toMatchObject({ sent: 2, failed: 0 });
    expect(calls.filter((c) => c.path === '/users/@me/channels')[0]?.body).toEqual({
      recipient_id: USER,
    });
    expect(dmTexts()[0]).toBe(
      'Mining Co sent you a Late notice for mining tax. Read it: https://dev.neocomdesk.com/corp-tax-book/verify/n1'
    );
    expect(sleeps).toEqual([DM_GAP_MS]);
    expect((await db.collection(DISCORD_DMS).get()).size).toBe(0);
    calls.length = 0;
    await runDiscordDms(deps());
    expect(calls).toEqual([]);
  });

  it('sends nothing when the pilot turned that kind off, or is not linked', async () => {
    await queueNotice('n1');
    expect(await runDiscordDms(deps())).toMatchObject({ 'not-linked': 1, sent: 0 });
    await linkMain({ lateNotice: true });
    await queueNotice('n2');
    await db.runTransaction(async (tx) =>
      queueSrpDm(tx, db, CORP, 'approveClaim', outcome('approved'), T0)
    );
    expect(await runDiscordDms(deps())).toMatchObject({ 'dm-off': 1, sent: 1 });
    expect(dmTexts()).toEqual([
      'Your SRP claim for killmail 555 was approved for 2.0M ISK. https://dev.neocomdesk.com/corp/srp',
    ]);
  });

  it('sends nothing to a link whose Character changed owner', async () => {
    await linkMain();
    await db.doc(`discordLinks/${GUILD}:${USER}`).update({ ownerChanged: true });
    await queueNotice('n1');
    expect(await runDiscordDms(deps())).toMatchObject({ 'not-linked': 1, sent: 0 });
  });

  it('sends nothing through an alt whose Player-layer owner is not the one who linked it', async () => {
    await linkMain();
    await db.doc(`playerCharacters/${MAIN}`).update({ ownerHash: 'seller' });
    await queueNotice('n1');
    expect(await runDiscordDms(deps())).toMatchObject({ 'not-linked': 1, sent: 0 });
  });

  it('does not retry a DM Discord refused', async () => {
    await linkMain();
    refuse = new DiscordApiError(403, 50007, 'Cannot send messages to this user');
    await queueNotice('n1');
    expect(await runDiscordDms(deps())).toMatchObject({ failed: 1 });
    refuse = null;
    calls.length = 0;
    expect(await runDiscordDms(deps())).toMatchObject({ sent: 0, failed: 0 });
    expect(calls).toEqual([]);
  });

  it('queues SRP DMs only for approve, reject and paid', async () => {
    await db.runTransaction(async (tx) => {
      queueSrpDm(tx, db, CORP, 'changeClaimAmount', outcome('approved'), T0);
      queueSrpDm(tx, db, CORP, 'rejectClaim', outcome('rejected'), T0);
    });
    const ids = (await db.collection(DISCORD_DMS).get()).docs.map((d) => d.id);
    expect(ids).toEqual([`${CORP}_srp_555_rejected`]);
  });

  it('drops a DM that waited too long', async () => {
    await linkMain();
    await queueNotice('old', [ALT], T0 - DM_STALE_MS - 1);
    expect(await runDiscordDms(deps())).toMatchObject({ stale: 1, sent: 0 });
    expect(calls).toEqual([]);
  });
});
