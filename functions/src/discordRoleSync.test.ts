import { afterAll, beforeEach, expect, it } from 'vitest';
import { DISCORD_GUILDS } from './discordInstallTypes.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { installRef } from './discordInstallStore.js';
import { DiscordApiError } from './discordRest.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { runDiscordRoleSync } from './discordRoleSync.js';
import type { Affiliation } from './sharedPopsEsi.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const OTHER = 98000002;
const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const GUILD = '900000000000000001';
const OFFICER = '800000000000000001';
const ROLES = {
  corpMember: '600000000000000001',
  guestMiner: '600000000000000002',
  public: '600000000000000003',
};
const T0 = Date.parse('2026-12-20T12:00:00Z');
const LEAVER = 10;
const STAYER = 11;
const OUTSIDER = 12;
const user = (id: number) => `70000000000000${id}`;

const affiliations = new Map<number, Affiliation>();
const calls: { method: string; path: string; body?: unknown }[] = [];
let failPath: RegExp | null = null;

const fetchImpl = (async (url: string | URL | Request) => {
  if (String(url).includes('universe/names')) {
    return Response.json([{ id: LEAVER, name: 'Quitter', category: 'character' }]);
  }
  return new Response('no', { status: 404 });
}) as typeof fetch;

const deps = (): DiscordFeedDeps => ({
  db,
  now: () => T0,
  apps: [APP],
  log: () => undefined,
  fetchImpl,
  rest: async (_app, method, path, body) => {
    calls.push({ method, path, body });
    if (failPath?.test(`${method} ${path}`)) throw new DiscordApiError(500, undefined, 'down');
    return null;
  },
  affiliations: async (ids) =>
    new Map(
      ids.flatMap((id) => {
        const found = affiliations.get(id);
        return found ? [[id, found] as const] : [];
      })
    ),
});

const link = (
  characterId: number,
  role: string,
  over: Record<string, unknown> = { ownerHash: 'h' }
) =>
  db.doc(`discordLinks/${GUILD}:${user(characterId)}`).set({
    guildId: GUILD,
    discordUserId: user(characterId),
    characterId,
    role,
    linkedAt: T0,
    ...over,
  });

const roleOf = async (characterId: number) =>
  (await db.doc(`discordLinks/${GUILD}:${user(characterId)}`).get()).get('role');

const roleCalls = () =>
  calls
    .filter((c) => c.path.includes('/roles/'))
    .map((c) => `${c.method} ${c.path.split('/').pop()}`);

emulatorSuite('Discord role sync (emulator)', () => {
  afterAll(clearEmulator);
  beforeEach(async () => {
    await clearEmulator();
    calls.length = 0;
    affiliations.clear();
    failPath = null;
    const value: DiscordInstall = {
      guildId: GUILD,
      applicationId: APP.id,
      corporationId: CORP,
      channels: { officer: OFFICER },
      roles: ROLES,
      features: { vettingInvite: true, popOre: false },
      startedBy: { characterId: 1, name: 'D' },
      connectedByDiscordUserId: '7',
      connectedAt: T0,
      updatedAt: T0,
    };
    await installRef(db, CORP).set(value);
    await db.doc(`${DISCORD_GUILDS}/${GUILD}`).set({ corporationId: CORP });
    affiliations.set(LEAVER, { corporationId: OTHER, allianceId: null });
    affiliations.set(STAYER, { corporationId: CORP, allianceId: null });
    affiliations.set(OUTSIDER, { corporationId: OTHER, allianceId: null });
    await link(LEAVER, 'corpMember');
    await link(STAYER, 'corpMember');
    await link(OUTSIDER, 'public');
  });

  it('swaps a leaver to Public, tells officers, and leaves everyone else alone', async () => {
    const summary = await runDiscordRoleSync(deps());
    expect(summary).toEqual({ guilds: 1, checked: 3, changed: 1, left: 1, gone: 0, unlinked: 0 });
    expect(await roleOf(LEAVER)).toBe('public');
    expect(roleCalls()).toEqual([
      `PUT ${ROLES.public}`,
      `DELETE ${ROLES.corpMember}`,
      `DELETE ${ROLES.guestMiner}`,
    ]);
    const note = calls.find((c) => c.path === `/channels/${OFFICER}/messages`);
    expect(note?.body).toMatchObject({
      content: `Quitter (<@${user(LEAVER)}>) left the corporation and is now Public.`,
      allowed_mentions: { parse: [] },
    });
    expect(
      calls.some(
        (c) => c.method === 'DELETE' && c.path.includes('/members/') && !c.path.includes('/roles/')
      )
    ).toBe(false);
  });

  it('makes a leaver a Guest Miner once the book shows their mining', async () => {
    await db
      .doc(`corpTaxBookBilledBy/char:${LEAVER}`)
      .set({ books: { [String(CORP)]: { total: 1 } } });
    await runDiscordRoleSync(deps());
    expect(await roleOf(LEAVER)).toBe('guestMiner');
  });

  it('promotes a linked outsider who has mined here without telling officers', async () => {
    await db
      .doc(`corpTaxBookBilledBy/char:${OUTSIDER}`)
      .set({ books: { [String(CORP)]: { total: 1 } } });
    await runDiscordRoleSync(deps());
    expect(await roleOf(OUTSIDER)).toBe('guestMiner');
    expect(JSON.stringify(calls.filter((c) => c.path.includes('/channels/')))).not.toContain(
      user(OUTSIDER)
    );
  });

  it('keeps the corp member role while any proven alt is in the corporation', async () => {
    affiliations.set(LEAVER + 100, { corporationId: CORP, allianceId: null });
    await db
      .doc(`playerCharacters/${LEAVER}`)
      .set({ characterId: LEAVER, playerId: 'p', ownerHash: 'h', provenAt: 'x' });
    await db
      .doc('players/p')
      .set({ id: 'p', characterIds: [LEAVER, LEAVER + 100], uids: [], updatedAt: 'x' });
    await runDiscordRoleSync(deps());
    expect(await roleOf(LEAVER)).toBe('corpMember');
  });

  it('waits out a link ESI does not know, and retries when Discord fails', async () => {
    affiliations.delete(LEAVER);
    await runDiscordRoleSync(deps());
    expect(await roleOf(LEAVER)).toBe('corpMember');
    affiliations.set(LEAVER, { corporationId: OTHER, allianceId: null });
    failPath = /PUT/;
    await runDiscordRoleSync(deps());
    expect(await roleOf(LEAVER)).toBe('corpMember');
    failPath = null;
    await runDiscordRoleSync(deps());
    expect(await roleOf(LEAVER)).toBe('public');
  });

  it('drops a link ESI misses three runs in a row to Public and tells officers', async () => {
    affiliations.delete(STAYER);
    await runDiscordRoleSync(deps());
    await runDiscordRoleSync(deps());
    expect(await roleOf(STAYER)).toBe('corpMember');
    calls.length = 0;
    await runDiscordRoleSync(deps());
    expect(await roleOf(STAYER)).toBe('public');
    const note = calls.find((c) => c.path === `/channels/${OFFICER}/messages`);
    expect(JSON.stringify(note?.body)).toContain(`could not be found in EVE 3 times in a row`);
  });

  it('forgets missed runs once ESI finds the Character again', async () => {
    affiliations.delete(STAYER);
    await runDiscordRoleSync(deps());
    await runDiscordRoleSync(deps());
    affiliations.set(STAYER, { corporationId: CORP, allianceId: null });
    await runDiscordRoleSync(deps());
    expect(
      (await db.doc(`discordLinks/${GUILD}:${user(STAYER)}`).get()).get('missedRuns')
    ).toBeUndefined();
  });

  it('keeps a sold Character link to retry when Discord will not take the roles', async () => {
    await link(STAYER, 'corpMember', { ownerHash: 'h', ownerChanged: true });
    failPath = new RegExp(`DELETE .*members/${user(STAYER)}/`);
    const summary = await runDiscordRoleSync(deps());
    expect(summary.unlinked).toBe(0);
    expect((await db.doc(`discordLinks/${GUILD}:${user(STAYER)}`).get()).exists).toBe(true);
    const note = calls.find((c) => c.path === `/channels/${OFFICER}/messages`);
    expect(JSON.stringify(note?.body)).toContain('could not take the roles');
  });

  it('removes the roles and the link of a sold Character, or of a link with no owner', async () => {
    await link(STAYER, 'corpMember', { ownerHash: 'h', ownerChanged: true });
    await link(OUTSIDER, 'public', {});
    const summary = await runDiscordRoleSync(deps());
    expect(summary.unlinked).toBe(2);
    expect((await db.doc(`discordLinks/${GUILD}:${user(STAYER)}`).get()).exists).toBe(false);
    expect((await db.doc(`discordLinks/${GUILD}:${user(OUTSIDER)}`).get()).exists).toBe(false);
    expect(roleCalls()).toEqual(
      expect.arrayContaining([`DELETE ${ROLES.corpMember}`, `DELETE ${ROLES.public}`])
    );
    const notes = calls.filter((c) => c.path === `/channels/${OFFICER}/messages`);
    expect(JSON.stringify(notes)).toContain(`<@${user(STAYER)}>`);
  });
});
