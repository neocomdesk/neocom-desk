import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { deleteCommunityData, removeMemberData } from './communitiesStore.js';
import { connectCommandHandler, disconnectButtonHandler } from './discordCommands.js';
import {
  postCommunityJoinRequest,
  postCommunityRequest,
  updateCommunityRequestPost,
} from './discordCommunityPost.js';
import {
  DISCORD_COMMUNITY_CLAIMS,
  DISCORD_COMMUNITY_GUILDS,
  DISCORD_COMMUNITY_INSTALLS,
} from './discordCommunityRecords.js';
import {
  getCommunityDiscord,
  leavingCommunityDiscord,
  listCommunityDiscordGuild,
  removeCommunityDiscord,
  saveCommunityDiscord,
  startCommunityDiscord,
} from './discordCommunityStore.js';
import { postFleetOpToDiscord } from './discordFleetOpPost.js';
import type { Interaction } from './discordInteractions.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { DiscordApiError } from './discordRest.js';
import type { FleetOpHeader } from './fleetModel.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const GUILD = '900000000000000001';
const CHANNEL = '800000000000000001';
const USER = '700000000000000001';
const MANAGE = String(1n << 5n);
const COMMUNITY = 'community-1';
const T0 = Date.parse('2027-01-02T12:00:00Z');

const ADMIN: Caller = { uid: 'char:1', ownerHash: 'h1' };
const MEMBER: Caller = { uid: 'char:2', ownerHash: 'h2' };
const OWNER = { ownerHash: 'h1', characterName: 'Ada Admin' };

let calls: { method: string; path: string; body: unknown }[] = [];
let failPosts = false;

const deps = (): DiscordFeedDeps => ({
  db,
  now: () => T0,
  apps: [APP],
  affiliations: async () => new Map(),
  log: () => undefined,
  fetchImpl: (async () => Response.json([])) as typeof fetch,
  rest: async (_app, method, path, body) => {
    calls.push({ method, path, body });
    if (failPosts && method === 'POST') throw new DiscordApiError(500, undefined, 'x');
    if (path.endsWith('/channels')) return [{ id: CHANNEL, name: 'board', type: 0 }];
    if (path.endsWith('/roles')) return [];
    if (path === `/guilds/${GUILD}`) return { name: 'Haulers' };
    return { id: '500000000000000001' };
  },
});

const community = () => db.collection('communities').doc(COMMUNITY);
const posts = () => calls.filter((c) => c.method === 'POST' && c.path.endsWith('/messages'));
const patches = () => calls.filter((c) => c.method === 'PATCH');

function command(code: string, over: Partial<Interaction> = {}): Interaction {
  return {
    type: 2,
    application_id: APP.id,
    guild_id: GUILD,
    member: { permissions: MANAGE, user: { id: USER } },
    data: { options: [{ name: 'connect', options: [{ name: 'code', value: code }] }] },
    ...over,
  };
}

const run = async (interaction: Interaction) =>
  String((await connectCommandHandler(db, () => T0)(interaction, APP)).data?.content);

async function connect(): Promise<void> {
  const { code } = await startCommunityDiscord(deps(), ADMIN, COMMUNITY, APP.id);
  await run(command(code));
}

const turnOn = (options: Record<string, boolean> = {}) =>
  saveCommunityDiscord(deps(), ADMIN, COMMUNITY, {
    channels: { requests: CHANNEL, fleetOps: CHANNEL, joinRequests: CHANNEL },
    options,
  });

const postRequestDoc = () =>
  community()
    .collection('itemRequests')
    .doc('r1')
    .set({
      ownerName: 'Ada Admin',
      location: 'Jita IV',
      lines: [{ typeId: 34, name: 'Tritanium', quantity: 1000, kind: 'item' }],
    });

const pledge = () =>
  community()
    .collection('itemRequests')
    .doc('r1')
    .collection('pledges')
    .doc(MEMBER.uid)
    .set({ ownerHash: 'h2', lines: { '0': { quantity: 400, delivered: 0 } } });

const fleetOp = (over: Partial<FleetOpHeader> = {}): FleetOpHeader =>
  ({
    name: 'Ore run',
    type: 'mining',
    startsAt: T0 + 3_600_000,
    formUp: 'Perimeter',
    fits: [],
    audience: { kind: 'community', id: COMMUNITY, name: 'Haulers' },
    endedAt: null,
    takesSignUps: true,
    ...over,
  }) as FleetOpHeader;

const embed = (call: { body: unknown }) => JSON.stringify(call.body);

emulatorSuite('Discord for a Community', () => {
  beforeEach(async () => {
    await clearEmulator();
    calls = [];
    failPosts = false;
    await community().set({ name: 'Haulers', adminUid: ADMIN.uid });
    await community().collection('members').doc(ADMIN.uid).set(OWNER);
    await community()
      .collection('members')
      .doc(MEMBER.uid)
      .set({ ownerHash: 'h2', characterName: 'Max Member' });
  });
  afterAll(clearEmulator);

  it('refuses every action from a Member who is not the admin', async () => {
    await connect();
    const denied = { code: 'permission-denied' };
    await expect(startCommunityDiscord(deps(), MEMBER, COMMUNITY, APP.id)).rejects.toMatchObject(
      denied
    );
    await expect(getCommunityDiscord(deps(), MEMBER, COMMUNITY)).rejects.toMatchObject(denied);
    await expect(listCommunityDiscordGuild(deps(), MEMBER, COMMUNITY)).rejects.toMatchObject(
      denied
    );
    await expect(
      saveCommunityDiscord(deps(), MEMBER, COMMUNITY, { options: { names: true } })
    ).rejects.toMatchObject(denied);
    await expect(removeCommunityDiscord(deps(), MEMBER, COMMUNITY)).rejects.toMatchObject(denied);
  });

  it('connects with a code, with every activity off and no corporation needed', async () => {
    const { code } = await startCommunityDiscord(deps(), ADMIN, COMMUNITY, APP.id);
    expect(await run(command(code))).toContain('Connected');
    const { install } = await getCommunityDiscord(deps(), ADMIN, COMMUNITY);
    expect(install).toMatchObject({
      guildId: GUILD,
      channels: {},
      options: { pledges: false, names: false, locations: false },
      connectedByName: 'Ada Admin',
      paused: false,
    });
    await postRequestDoc();
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    await postFleetOpToDiscord(deps(), 'op1', fleetOp(), null);
    expect(posts()).toEqual([]);
    expect((await db.collection('discordGuilds').get()).size).toBe(0);
  });

  it('refuses the code once its maker is no longer admin, or without Manage Server', async () => {
    const { code } = await startCommunityDiscord(deps(), ADMIN, COMMUNITY, APP.id);
    expect(
      await run(command(code, { member: { permissions: '0', user: { id: USER } } }))
    ).toContain('Manage Server');
    await community().update({ adminUid: MEMBER.uid });
    expect(await run(command(code))).toContain('current Community admin');
    expect((await db.collection(DISCORD_COMMUNITY_INSTALLS).get()).size).toBe(0);
  });

  it('posts a Request once, without names or locations, and edits it on a Pledge', async () => {
    await connect();
    await turnOn({ pledges: true });
    await postRequestDoc();
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    expect(posts()).toHaveLength(1);
    expect(embed(posts()[0]!)).toContain('1,000 × Tritanium');
    expect(embed(posts()[0]!)).not.toMatch(/Ada Admin|Jita IV/);
    await pledge();
    await updateCommunityRequestPost(deps(), COMMUNITY, 'r1');
    expect(patches()).toHaveLength(1);
    expect(patches()[0]!.path).toBe(`/channels/${CHANNEL}/messages/500000000000000001`);
    expect(embed(patches()[0]!)).toContain('400 pledged');
    expect(embed(patches()[0]!)).not.toContain('Max Member');
  });

  it('names pilots and places once the admin turns them on', async () => {
    await connect();
    await turnOn({ names: true, locations: true });
    await postRequestDoc();
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    await postCommunityJoinRequest(deps(), COMMUNITY, 'char:3', {
      characterName: 'Nia New',
      requestedAt: T0,
    });
    await postFleetOpToDiscord(deps(), 'op1', fleetOp(), null, 'Max Member');
    const sent = posts().map(embed).join('\n');
    for (const shown of ['Ada Admin', 'Jita IV', 'Nia New', 'Perimeter', 'Max Member']) {
      expect(sent).toContain(shown);
    }
    await pledge();
    await updateCommunityRequestPost(deps(), COMMUNITY, 'r1');
    expect(patches()).toEqual([]);
  });

  it('posts a Community Fleet Op once, unless skipped, with answer buttons', async () => {
    await connect();
    await turnOn();
    await postFleetOpToDiscord(deps(), 'skipped', fleetOp({ discordSkip: true }), null);
    await postFleetOpToDiscord(deps(), 'op1', fleetOp(), null);
    await postFleetOpToDiscord(deps(), 'op1', fleetOp(), null);
    expect(posts()).toHaveLength(1);
    expect(embed(posts()[0]!)).toContain('Ore run');
    expect(embed(posts()[0]!)).not.toContain('Perimeter');
    expect(embed(posts()[0]!)).toContain('rsvp:op1:coming');
  });

  it('pauses when the connecting admin hands over', async () => {
    await connect();
    await turnOn();
    await community().update({ adminUid: MEMBER.uid });
    await postRequestDoc();
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    expect(posts()).toEqual([]);
    expect((await getCommunityDiscord(deps(), MEMBER, COMMUNITY)).install?.paused).toBe(true);
  });

  it('stops posting after a disconnect and leaves the server', async () => {
    await connect();
    await turnOn();
    await removeCommunityDiscord(deps(), ADMIN, COMMUNITY);
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/users/@me/guilds/${GUILD}` });
    await postRequestDoc();
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    expect(posts()).toEqual([]);
  });

  it('stays in a server a corporation also uses, and leaves its connection alone', async () => {
    const corporation = { corporationId: 98000001, applicationId: APP.id };
    await db.collection('discordGuilds').doc(GUILD).set(corporation);
    await connect();
    await removeCommunityDiscord(deps(), ADMIN, COMMUNITY);
    expect(calls.filter((c) => c.method === 'DELETE')).toEqual([]);
    expect((await db.collection('discordGuilds').doc(GUILD).get()).data()).toEqual(corporation);
  });

  it('disconnects from inside Discord', async () => {
    await connect();
    await disconnectButtonHandler(db)(
      command('', {
        data: { custom_id: `disconnect:community:${COMMUNITY}` },
      }),
      APP
    );
    expect((await db.collection(DISCORD_COMMUNITY_INSTALLS).get()).size).toBe(0);
    expect((await db.collection(DISCORD_COMMUNITY_GUILDS).get()).size).toBe(0);
  });

  it('offers to disconnect only the Community when its server is taken', async () => {
    await db
      .collection('discordGuilds')
      .doc(GUILD)
      .set({ corporationId: 98000001, applicationId: APP.id });
    await connect();
    await db.collection(DISCORD_COMMUNITY_INSTALLS).doc(COMMUNITY).delete();
    const { code } = await startCommunityDiscord(deps(), ADMIN, COMMUNITY, APP.id);
    const reply = await connectCommandHandler(db, () => T0)(command(code), APP);
    const offered = JSON.stringify(reply.data?.components);
    expect(offered).toContain('Disconnect Community');
    expect(offered).not.toContain('Disconnect corporation');
  });

  it('leaves the server when the Community is deleted', async () => {
    await connect();
    await leavingCommunityDiscord(deps(), COMMUNITY, () =>
      deleteCommunityData(db, COMMUNITY, ADMIN.uid)
    );
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: `/users/@me/guilds/${GUILD}` });
  });

  it("forgets a former admin's connection when their data goes", async () => {
    await connect();
    await community().update({ adminUid: MEMBER.uid });
    await removeMemberData(db, COMMUNITY, ADMIN.uid);
    expect((await db.collection(DISCORD_COMMUNITY_INSTALLS).get()).size).toBe(0);
    expect((await db.collection(DISCORD_COMMUNITY_GUILDS).get()).size).toBe(0);
  });

  it('retries a post that Discord failed to take', async () => {
    await connect();
    await turnOn();
    await postRequestDoc();
    failPosts = true;
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    failPosts = false;
    await postCommunityRequest(deps(), COMMUNITY, 'r1');
    expect(posts()).toHaveLength(2);
  });

  it('drops the connection and its codes with the Community', async () => {
    await connect();
    await db.collection(DISCORD_COMMUNITY_CLAIMS).doc('LEFTOVER').set({ communityId: COMMUNITY });
    await deleteCommunityData(db, COMMUNITY, ADMIN.uid);
    for (const name of [
      DISCORD_COMMUNITY_INSTALLS,
      DISCORD_COMMUNITY_GUILDS,
      DISCORD_COMMUNITY_CLAIMS,
    ]) {
      expect((await db.collection(name).get()).size).toBe(0);
    }
  });
});
