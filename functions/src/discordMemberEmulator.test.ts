import { afterAll, beforeEach, expect, it } from 'vitest';
import { installRef } from './discordInstallStore.js';
import { DISCORD_GUILDS, DISCORD_LINKS } from './discordInstallTypes.js';
import type { DiscordInstall } from './discordInstallModel.js';
import type { Interaction, InteractionResponse } from './discordInteractions.js';
import { runFleetOpReminders } from './discordFleetOpPost.js';
import {
  memberCommandHandlers,
  MEMBERS_ONLY,
  NOT_LINKED,
  rsvpButtonHandler,
  TAX_COOLDOWN,
} from './discordMemberCommands.js';
import { DISCORD_POSTS } from './discordOfficerPost.js';
import { runWeeklyDigest } from './discordWeeklyDigest.js';
import { DAY_MS } from './timeConstants.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const GUILD = '900000000000000001';
const USER = '700000000000000001';
const PILOT = 2112000001;
const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const OFFICER_CH = '800000000000000001';
const OPS_CH = '800000000000000004';
const MONDAY = Date.parse('2026-12-21T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

let sent: { path: string; body: Record<string, unknown> }[] = [];

const deps = (now = MONDAY) => ({
  db,
  now: () => now,
  apps: [APP],
  affiliations: async () => new Map(),
  log: () => undefined,
  rest: async (_app: unknown, _method: string, path: string, body?: unknown) => {
    sent.push({ path, body: body as Record<string, unknown> });
    return {};
  },
  fetchImpl: (async (url: string | URL | Request) =>
    String(url).includes(`/corporations/${CORP}/`)
      ? Response.json({ member_count: 10 })
      : new Response('no', { status: 404 })) as typeof fetch,
});

async function install(channels: DiscordInstall['channels']) {
  const value: DiscordInstall = {
    guildId: GUILD,
    applicationId: APP.id,
    corporationId: CORP,
    channels,
    roles: {},
    features: { vettingInvite: true, popOre: false },
    startedBy: { characterId: 1, name: 'D' },
    connectedByDiscordUserId: '7',
    connectedAt: MONDAY,
    updatedAt: MONDAY,
  };
  await installRef(db, CORP).set(value);
  await db.collection(DISCORD_GUILDS).doc(GUILD).set({ corporationId: CORP });
}

const link = (
  role: string,
  user = USER,
  characterId = PILOT,
  over: Record<string, unknown> = { ownerHash: 'h' }
) =>
  db
    .collection(DISCORD_LINKS)
    .doc(`${GUILD}:${user}`)
    .set({ guildId: GUILD, discordUserId: user, characterId, role, linkedAt: MONDAY, ...over });

const corp = () => db.collection('corps').doc(String(CORP));

const ask = (data: Interaction['data'], type = 2): Interaction => ({
  type,
  application_id: APP.id,
  guild_id: GUILD,
  member: { user: { id: USER } },
  data,
});

const settled = async (res: InteractionResponse): Promise<InteractionResponse> =>
  res.followUp ? settled(await res.followUp()) : res;

const content = async (res: InteractionResponse | Promise<InteractionResponse>) =>
  String((await settled(await res)).data?.content ?? '');

async function op(id: string, over: Record<string, unknown> = {}) {
  await db
    .collection('fleetOps')
    .doc(id)
    .set({
      id,
      name: 'Roam',
      type: 'combat',
      audience: { kind: 'corp', id: String(CORP), name: 'Corp' },
      audienceKey: `corp:${CORP}`,
      startsAt: MONDAY + 20 * 60_000,
      formUp: 'Efa',
      creatorName: 'Creator Pilot',
      bossName: 'Boss Pilot',
      fits: [],
      takesSignUps: true,
      startedAt: null,
      endedAt: null,
      deletedAt: null,
      lastReadAt: null,
      visibleUntil: Number.MAX_SAFE_INTEGER,
      signUpCount: 0,
      attendeeIds: [],
      updatedAt: MONDAY - 1000,
      ...over,
    });
}

beforeEach(async () => {
  await clearEmulator();
  sent = [];
  await install({ officer: OFFICER_CH, fleetOps: OPS_CH });
});
afterAll(clearEmulator);

emulatorSuite('member commands', () => {
  const handlers = () => memberCommandHandlers(deps());

  it('asks an unlinked member to link first', async () => {
    const res = await handlers().tax(ask({ name: 'tax' }), APP);
    expect(await content(res)).toBe(NOT_LINKED);
    expect(res.data?.flags).toBe(64);
  });

  it('treats a link whose Character changed owner, or that has no owner, as not linked', async () => {
    await link('corpMember', USER, PILOT, { ownerHash: 'h', ownerChanged: true });
    expect(await content(handlers().srp(ask({ name: 'srp' }), APP))).toBe(NOT_LINKED);
    await link('corpMember', USER, PILOT, {});
    expect(await content(handlers().tax(ask({ name: 'tax' }), APP))).toBe(NOT_LINKED);
  });

  it('answers /tax after acknowledging it, at most once per half minute per member', async () => {
    await link('corpMember');
    const first = await handlers().tax(ask({ name: 'tax' }), APP);
    expect(first.type).toBe(5);
    expect(await content(first)).toContain('does not keep');
    expect(await content(handlers().tax(ask({ name: 'tax' }), APP))).toBe(TAX_COOLDOWN);
    const later = memberCommandHandlers(deps(MONDAY + 31_000));
    expect(await content(later.tax(ask({ name: 'tax' }), APP))).toContain('does not keep');
  });

  it('keeps the corporation schedule from linked outsiders', async () => {
    await link('public');
    expect(await content(handlers().ops(ask({ name: 'ops' }), APP))).toBe(MEMBERS_ONLY);
    expect(await content(handlers().pops(ask({ name: 'pops' }), APP))).toBe(MEMBERS_ONLY);
  });

  it('tells a member what they owe', async () => {
    await link('corpMember');
    await corp().set({ active: true });
    await corp()
      .collection('accounts')
      .doc(`solo:${PILOT}`)
      .set({
        minerId: `solo:${PILOT}`,
        owed: 12_300_000,
        paid: 0,
        days: 3,
        oldest: '2026-12-01',
        at: iso(MONDAY),
      });
    const text = await content(handlers().tax(ask({ name: 'tax' }), APP));
    expect(text).toContain('12.3M ISK');
    expect(text).toContain('2026-12-01');
  });

  it('lists the member open SRP claims only', async () => {
    await link('corpMember');
    const claims = corp().collection('srpClaims');
    await claims.doc('1').set({
      characterId: PILOT,
      characterName: 'Me',
      state: 'pending',
      killedAt: MONDAY,
      amount: null,
    });
    await claims
      .doc('2')
      .set({ characterId: PILOT, characterName: 'Me', state: 'paid', killedAt: MONDAY, amount: 1 });
    await claims.doc('3').set({
      characterId: 99,
      characterName: 'Other',
      state: 'pending',
      killedAt: MONDAY,
      amount: null,
    });
    const text = await content(handlers().srp(ask({ name: 'srp' }), APP));
    expect(text).toContain('Me');
    expect(text).toContain('Waiting for review');
    expect(text).not.toContain('Other');
    expect(text.match(/^- /gm)).toHaveLength(1);
  });

  it('lists upcoming pops and ops', async () => {
    await link('corpMember');
    await corp().set({ active: true });
    await corp()
      .collection('extractions')
      .doc('x1')
      .set({
        structureId: 1,
        moonId: 4,
        extractionStartTime: iso(MONDAY - DAY_MS),
        chunkArrivalTime: iso(MONDAY + DAY_MS),
        naturalDecayTime: iso(MONDAY + DAY_MS + 3 * 3_600_000),
      });
    await op('op1');
    await op('old', { endedAt: MONDAY - DAY_MS, visibleUntil: MONDAY + DAY_MS });
    expect(await content(handlers().pops(ask({ name: 'pops' }), APP))).toContain(
      `<t:${(MONDAY + DAY_MS) / 1000}:F>`
    );
    const ops = await content(handlers().ops(ask({ name: 'ops' }), APP));
    expect(ops).toContain('/fleets/op1');
    expect(ops).not.toContain('/fleets/old');
  });
});

emulatorSuite('RSVP buttons', () => {
  const press = (answer: string) =>
    rsvpButtonHandler(deps())(ask({ custom_id: `rsvp:op1:${answer}` }, 3), APP);
  const signup = () =>
    db.collection('fleetOps').doc('op1').collection('signups').doc(String(PILOT));

  it('changes the answer on an existing sign-up and keeps the ship', async () => {
    await link('corpMember');
    await op('op1', { signUpCount: 1 });
    await signup().set({
      characterId: PILOT,
      name: 'Me',
      role: 'dps',
      shipTypeId: 587,
      answer: 'coming',
      at: 1,
    });
    expect(await content(press('maybe'))).toBe('You are down as maybe.');
    expect((await signup().get()).data()).toMatchObject({ answer: 'maybe', shipTypeId: 587 });
    expect(await content(press('no'))).toBe('Your sign-up is removed.');
    expect((await signup().get()).exists).toBe(false);
    expect((await db.collection('fleetOps').doc('op1').get()).get('signUpCount')).toBe(0);
  });

  it('answers for every signed-up Character of the player', async () => {
    const ALT = 2112000009;
    await link('corpMember');
    await db
      .collection('playerCharacters')
      .doc(String(PILOT))
      .set({ characterId: PILOT, playerId: 'p1', ownerHash: 'h', provenAt: 1 });
    await db
      .collection('players')
      .doc('p1')
      .set({ characterIds: [PILOT, ALT] });
    await op('op1', { signUpCount: 2 });
    const entries = db.collection('fleetOps').doc('op1').collection('signups');
    for (const id of [PILOT, ALT]) {
      await entries
        .doc(String(id))
        .set({ characterId: id, name: 'X', role: 'dps', shipTypeId: 587, answer: 'coming', at: 1 });
    }
    expect(await content(press('no'))).toBe('Your sign-up is removed.');
    expect((await entries.get()).size).toBe(0);
    expect((await db.collection('fleetOps').doc('op1').get()).get('signUpCount')).toBe(0);
  });

  it('sends a pilot without a sign-up to the app to pick a ship', async () => {
    await link('corpMember');
    await op('op1');
    expect(await content(press('coming'))).toContain('https://neocomdesk.com/fleets/op1');
  });
});

emulatorSuite('Fleet Op start reminders', () => {
  it('reminds once, only for ops that were posted', async () => {
    await op('op1');
    await op('op2');
    await db.collection(DISCORD_POSTS).doc(`${CORP}_fleetop-op1`).set({
      corporationId: CORP,
      feed: 'fleetOps',
      key: 'fleetop-op1',
      state: 'sent',
      at: MONDAY,
    });
    await runFleetOpReminders(deps());
    await runFleetOpReminders(deps());
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe(`/channels/${OPS_CH}/messages`);
    expect(JSON.stringify(sent[0].body.embeds)).toContain('/fleets/op1');
    expect(JSON.stringify(sent[0].body.embeds)).toContain('Boss Pilot');
  });
});

emulatorSuite('Fleet Op start reminders, too late', () => {
  it('sends no start reminder for an op less than five minutes away', async () => {
    await op('soon', { startsAt: MONDAY + 4 * 60_000 });
    await db.collection(DISCORD_POSTS).doc(`${CORP}_fleetop-soon`).set({
      corporationId: CORP,
      feed: 'fleetOps',
      key: 'fleetop-soon',
      state: 'sent',
      at: MONDAY,
    });
    expect((await runFleetOpReminders(deps())).reminded).toBe(0);
    expect(sent).toHaveLength(0);
  });
});

emulatorSuite('weekly officer digest', () => {
  it('posts counts to the officer channel once a week, on Monday only', async () => {
    await install({ officer: OFFICER_CH, fleetOps: OPS_CH, structures: '800000000000000005' });
    await link('corpMember');
    await link('corpMember', '700000000000000002', 2112000002);
    await db
      .collection(DISCORD_POSTS)
      .doc(`${CORP}_str-fuelLow-55-1`)
      .set({
        corporationId: CORP,
        feed: 'structures',
        key: 'str-fuelLow-55-1',
        state: 'sent',
        at: MONDAY - DAY_MS,
      });
    await op('done', {
      endedAt: MONDAY - DAY_MS,
      visibleUntil: MONDAY + 29 * DAY_MS,
      attendeeIds: [1, 2, 3],
    });
    await op('closed', {
      endedAt: MONDAY - 2 * DAY_MS,
      visibleUntil: MONDAY - DAY_MS,
      attendeeIds: [4],
    });
    await runWeeklyDigest(deps(MONDAY + DAY_MS));
    expect(sent).toHaveLength(0);
    await runWeeklyDigest(deps());
    await runWeeklyDigest(deps(MONDAY + 3_600_000));
    expect(sent).toHaveLength(1);
    const text = String(sent[0].body.content);
    expect(sent[0].path).toBe(`/channels/${OFFICER_CH}/messages`);
    expect(text).toContain('8 corp members have not linked a Character (2 of 10 linked)');
    expect(text).toContain('Fuel: 1 structure');
    expect(text).toContain('2 ops, 4 pilots');
    expect(text).not.toContain('Moon tax');
  });

  it('counts corp members whose unpaid tax is older than the book allows', async () => {
    await corp().set({ active: true, overdueDays: 14 });
    const account = (id: string, oldest: string) =>
      corp()
        .collection('accounts')
        .doc(id)
        .set({ minerId: id, owed: 5e6, paid: 0, days: 2, oldest, at: iso(MONDAY) });
    await account('solo:1', '2026-11-01');
    await account('solo:2', '2026-12-20');
    await runWeeklyDigest(deps());
    expect(String(sent[0].body.content)).toContain(
      'Moon tax: 1 corp member owes tax older than 14 days.'
    );
    expect(String(sent[0].body.content)).toContain('Fuel: not tracked.');
  });
});
