import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { uidForCharacter } from './verifyEveToken.js';
import { withDiscordDms } from './discordDmPush.js';
import {
  linkDiscordAccount,
  noteDiscordOwner,
  previewDiscordLink,
  unlinkDiscordAccount,
  type DiscordLinkDeps,
} from './discordLinkStore.js';
import { DISCORD_GUILDS, DISCORD_LINKS } from './discordInstallTypes.js';
import { discordLinkKey, signDiscordLinkToken } from './discordLinkToken.js';
import {
  DISCORD_PERSONAL_LINKS,
  DISCORD_ZONE_WATCHES,
  dmToken,
  personalLinksOf,
} from './discordPersonalLink.js';
import {
  getDiscordAlerts,
  saveDiscordAlerts,
  unlinkDiscordAlerts,
} from './discordPersonalStore.js';
import { DiscordApiError } from './discordRest.js';
import { runDiscordZoneAlerts } from './discordZoneAlerts.js';
import { DEVICE_REGISTRATIONS_COLLECTION, PROJECTIONS_COLLECTION } from './projectionStore.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const USER = '700000000000000001';
const PILOT = 10;
const STRANGER = 12;
const T0 = Date.parse('2027-01-01T12:00:00Z');
const DAY = 86_400_000;
const KEY = discordLinkKey(Buffer.alloc(32, 3));

let now = T0;
let refuse = false;
const messages: string[] = [];
const opened: string[] = [];

const deps = (): DiscordLinkDeps => ({
  db,
  now: () => now,
  verifyToken: async (token) => {
    const id = Number(/^tok-(\d+)$/.exec(token)?.[1]);
    return { characterId: id, ownerHash: `h${id}`, name: `Pilot ${id}`, scopes: [], clientId: 'c' };
  },
  readIdentity: async () => {
    throw new Error('unused');
  },
  lookupCorporation: async () => 0,
  apps: [APP],
  log: () => undefined,
  rest: async (_app, _method, path, body) => {
    if (path.startsWith('/users/') && !body) return { username: `user-${path.slice(-1)}` };
    if (path === '/users/@me/channels') {
      opened.push((body as { recipient_id: string }).recipient_id);
      return { id: '800000000000000001' };
    }
    if (refuse) throw new DiscordApiError(403, 50278, 'no mutual guilds');
    messages.push((body as { content: string }).content);
    return null;
  },
  linkKey: () => KEY,
  affiliations: async () => new Map(),
});

const caller = (id: number): Caller => ({ uid: uidForCharacter(id), ownerHash: `h${id}` });

const personalToken = (discordUserId = USER) =>
  signDiscordLinkToken(KEY, {
    applicationId: APP.id,
    guildId: '',
    discordUserId,
    discordName: 'kesh',
    guildName: '',
    expiresAt: now + 60_000,
  });

const link = (id: number, token = personalToken()) =>
  linkDiscordAccount(deps(), caller(id), { accessToken: `tok-${id}`, token });

const save = (events: string[], extra: Record<string, unknown> = {}) =>
  saveDiscordAlerts(deps(), caller(PILOT), {
    accessToken: `tok-${PILOT}`,
    events,
    ...extra,
  });

const push = () =>
  withDiscordDms({ send: async () => 'fcm' }, () => ({ ...deps(), rest: deps().rest }));

const fire = (eventId: string, occurrenceKey: string, fireAt = String(now)) => ({
  token: dmToken(PILOT),
  data: {
    characterId: String(PILOT),
    eventId,
    occurrenceKey,
    fireAt,
    title: 'Job done',
    body: 'Rifter is ready',
  },
});

const registration = () =>
  db.collection(DEVICE_REGISTRATIONS_COLLECTION).doc(`discord-${PILOT}`).get();

emulatorSuite('personal Discord alerts', () => {
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    refuse = false;
    messages.length = 0;
    opened.length = 0;
  });
  afterAll(clearEmulator);

  it('links a Character to the Discord account in the signed address, with no server', async () => {
    const token = personalToken();
    await expect(previewDiscordLink(deps(), token)).resolves.toMatchObject({ personal: true });
    await expect(link(PILOT, token)).resolves.toMatchObject({ personal: { delivered: true } });
    await expect(
      getDiscordAlerts(deps(), caller(PILOT), { accessToken: 'tok-10' })
    ).resolves.toEqual({
      recipient: { name: 'kesh', personal: true },
      accounts: [],
      events: [],
      refused: false,
      stored: true,
    });
  });

  it('refuses a caller who does not own the Character, and a used address', async () => {
    const token = personalToken();
    await expect(
      linkDiscordAccount(deps(), caller(STRANGER), { accessToken: `tok-${PILOT}`, token })
    ).rejects.toThrow();
    expect(await personalLinksOf(db, PILOT)).toHaveLength(0);
    await link(PILOT, token);
    await expect(link(STRANGER, token)).rejects.toThrow('already used');
    expect(await personalLinksOf(db, STRANGER)).toHaveLength(0);
  });

  it('sends only chosen kinds, once each', async () => {
    await link(PILOT);
    await save(['industryJobComplete']);
    messages.length = 0;
    const sender = push();
    await sender.send(fire('industryJobComplete', '10:job:1'));
    await sender.send(fire('industryJobComplete', '10:job:1'));
    await sender.send(fire('newMail', '10:mail:1'));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('Rifter is ready');
  });

  it('records a refused DM instead of retrying it', async () => {
    await link(PILOT);
    await save(['industryJobComplete']);
    refuse = true;
    await expect(push().send(fire('industryJobComplete', '10:job:2'))).resolves.toBe('discord');
    await expect(
      getDiscordAlerts(deps(), caller(PILOT), { accessToken: 'tok-10' })
    ).resolves.toMatchObject({ refused: true });
  });

  it('keeps rows only for chosen kinds and removes everything on unlink', async () => {
    await link(PILOT);
    const row = (eventId: string) => ({
      eventId,
      occurrenceKey: `10:${eventId}:1`,
      fireAt: now + 60_000,
      title: 'T',
      body: 'B',
    });
    await save(['industryJobComplete', 'priceZoneEntered'], {
      rows: [row('industryJobComplete'), row('cloneJumpReady')],
      zone: { regionId: 10000002, typeIds: [34] },
    });
    expect((await registration()).get('fcmToken')).toBe('discord:10');
    const rows = await db.collection(PROJECTIONS_COLLECTION).get();
    expect(rows.docs.map((doc) => doc.get('eventId'))).toEqual(['industryJobComplete']);

    await unlinkDiscordAlerts(deps(), caller(PILOT), { accessToken: 'tok-10' });
    for (const name of [DISCORD_PERSONAL_LINKS, PROJECTIONS_COLLECTION, DISCORD_ZONE_WATCHES]) {
      expect((await db.collection(name).get()).size).toBe(0);
    }
    expect((await registration()).exists).toBe(false);
    await expect(push().send(fire('industryJobComplete', '10:job:3'))).rejects.toMatchObject({
      code: 'messaging/registration-token-not-registered',
    });
  });

  it('forgets the link once the Character has a new owner', async () => {
    await link(PILOT);
    await noteDiscordOwner(db, PILOT, 'someone-else');
    expect(await personalLinksOf(db, PILOT)).toHaveLength(0);
  });

  it('tells a pilot once when a pinned item drops into the low zone', async () => {
    await link(PILOT);
    await save(['priceZoneEntered'], { zone: { regionId: 10000002, typeIds: [34] } });
    messages.length = 0;
    const history = (latest: number) =>
      Array.from({ length: 40 }, (_, i) => ({
        date: new Date(now - (i + 1) * DAY).toISOString().slice(0, 10),
        average: i === 0 ? latest : 100,
      }));
    let latest = 100;
    const run = () =>
      runDiscordZoneAlerts({
        db,
        now: () => now,
        push: push(),
        history: async () => ({ points: history(latest), stop: false }),
        names: async () => new Map([[34, 'Tritanium']]),
        log: () => undefined,
      });
    await expect(run()).resolves.toMatchObject({ watches: 1, sent: 0 });
    now += DAY;
    latest = 60;
    await expect(run()).resolves.toMatchObject({ sent: 1 });
    await expect(run()).resolves.toMatchObject({ watches: 0, sent: 0 });
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain('Tritanium is low');
  });

  it('sends nothing for another Character addressed to the same token', async () => {
    await link(PILOT);
    await save(['industryJobComplete']);
    messages.length = 0;
    const forged = fire('industryJobComplete', '12:job:1');
    await push().send({ ...forged, data: { ...forged.data, characterId: String(STRANGER) } });
    expect(messages).toHaveLength(0);
  });

  it('keeps the choices when another device uploads rows from a stale list', async () => {
    await link(PILOT);
    await save(['newMail']);
    await expect(
      saveDiscordAlerts(deps(), caller(PILOT), { accessToken: `tok-${PILOT}`, rows: [] })
    ).resolves.toEqual({ events: ['newMail'] });
  });

  it('leaves the current link alone when a used address is opened again', async () => {
    const first = personalToken();
    await link(PILOT, first);
    await link(PILOT, personalToken('700000000000000002'));
    await expect(link(PILOT, first)).rejects.toThrow('already used');
    const [held] = await personalLinksOf(db, PILOT);
    expect(held?.link.discordUserId).toBe('700000000000000002');
  });

  const OTHER = '700000000000000002';
  const THIRD = '700000000000000003';
  const GUILD = '900000000000000001';
  const SECOND_GUILD = '900000000000000002';

  const serverLink = async (guildId: string, discordUserId: string, corporationId = 98000001) => {
    await db.doc(`${DISCORD_GUILDS}/${guildId}`).set({ corporationId });
    await db
      .doc(`corps/${corporationId}/discord/install`)
      .set({ corporationId, guildId, applicationId: APP.id, roles: {} });
    await db.doc(`${DISCORD_LINKS}/${guildId}:${discordUserId}`).set({
      guildId,
      discordUserId,
      characterId: PILOT,
      ownerHash: 'h10',
      role: 'corpMember',
      linkedAt: now,
    });
  };

  const view = () => getDiscordAlerts(deps(), caller(PILOT), { accessToken: 'tok-10' });
  const unlinkServer = (guildId: string) =>
    unlinkDiscordAccount(deps(), caller(PILOT), { accessToken: 'tok-10', guildId });

  it('lets a server-linked Character turn alerts on with no /link', async () => {
    await serverLink(GUILD, USER);
    await expect(view()).resolves.toMatchObject({
      recipient: { personal: false },
      accounts: [{ guildId: GUILD, receives: true }],
      events: [],
    });
    await save(['industryJobComplete']);
    await push().send(fire('industryJobComplete', '10:job:1'));
    expect(opened).toEqual([USER]);
    expect(messages).toHaveLength(1);
  });

  it('ignores a Discord account named by the client', async () => {
    await serverLink(GUILD, USER);
    await save(['industryJobComplete'], { discordUserId: OTHER, serverUserId: OTHER });
    await push().send(fire('industryJobComplete', '10:job:1'));
    expect(opened).toEqual([USER]);
  });

  it('sends nothing once the server link names another account', async () => {
    await serverLink(GUILD, USER);
    await save(['industryJobComplete']);
    await db.doc(`${DISCORD_LINKS}/${GUILD}:${USER}`).delete();
    await serverLink(GUILD, OTHER);
    await push().send(fire('industryJobComplete', '10:job:1'));
    expect(messages).toHaveLength(0);
    await expect(view()).resolves.toMatchObject({ events: [] });
    await expect(
      saveDiscordAlerts(deps(), caller(PILOT), { accessToken: 'tok-10', rows: [] })
    ).rejects.toThrow('not linked');
  });

  it('picks no account when servers disagree, until /link names one', async () => {
    await serverLink(GUILD, USER);
    await save(['industryJobComplete']);
    await serverLink(SECOND_GUILD, OTHER, 98000002);
    await push().send(fire('industryJobComplete', '10:job:1'));
    expect(messages).toHaveLength(0);
    await expect(view()).resolves.toMatchObject({ recipient: null });
    await expect(save(['newMail'])).rejects.toThrow('not linked');
    await link(PILOT, personalToken(THIRD));
    await expect(view()).resolves.toMatchObject({
      recipient: { personal: true },
      accounts: [{ receives: false }, { receives: false }],
      events: [],
    });
  });

  it('keeps the choices when /link names the same account as the server', async () => {
    await serverLink(GUILD, USER);
    await save(['industryJobComplete']);
    await link(PILOT);
    await expect(view()).resolves.toMatchObject({ events: ['industryJobComplete'] });
  });

  it('turns alerts off without touching the server link', async () => {
    await serverLink(GUILD, USER);
    await link(PILOT);
    await save(['industryJobComplete']);
    await save([]);
    await unlinkDiscordAlerts(deps(), caller(PILOT), { accessToken: 'tok-10' });
    expect((await db.collection(DISCORD_LINKS).get()).size).toBe(1);
    expect(await personalLinksOf(db, PILOT)).toHaveLength(0);
  });

  it('drops alerts that depended on a server link the pilot unlinks, and no others', async () => {
    await serverLink(GUILD, USER);
    await save(['industryJobComplete']);
    await unlinkServer(GUILD);
    expect(await personalLinksOf(db, PILOT)).toHaveLength(0);
    expect((await registration()).exists).toBe(false);

    await serverLink(GUILD, USER);
    await link(PILOT);
    await unlinkServer(GUILD);
    expect(await personalLinksOf(db, PILOT)).toHaveLength(1);
  });

  it('forgets server-link choices once the Character has a new owner', async () => {
    await serverLink(GUILD, USER);
    await save(['industryJobComplete']);
    await noteDiscordOwner(db, PILOT, 'someone-else');
    expect(await personalLinksOf(db, PILOT)).toHaveLength(0);
  });

  it('sends through the bot of a server still linked', async () => {
    const OTHER_APP = '1584309525375094999';
    const used: string[] = [];
    const two = (): DiscordLinkDeps => ({
      ...deps(),
      apps: [APP, { ...APP, id: OTHER_APP }],
      rest: async (app, method, path, body) => {
        if (path.endsWith('/messages')) used.push(app.id);
        return deps().rest(app, method, path, body);
      },
    });
    await serverLink(GUILD, USER);
    now += 1;
    await serverLink(SECOND_GUILD, USER, 98000002);
    await db.doc('corps/98000002/discord/install').update({ applicationId: OTHER_APP });
    await saveDiscordAlerts(two(), caller(PILOT), {
      accessToken: 'tok-10',
      events: ['industryJobComplete'],
    });
    await unlinkDiscordAccount(two(), caller(PILOT), { accessToken: 'tok-10', guildId: GUILD });
    await withDiscordDms({ send: async () => 'fcm' }, two).send(
      fire('industryJobComplete', '10:job:1')
    );
    expect(used).toEqual([OTHER_APP]);
  });
});
