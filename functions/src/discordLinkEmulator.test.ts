import { HttpsError } from 'firebase-functions/v2/https';
import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { parseBookCall } from './corpTaxBook.js';
import { ROLES_SCOPE, type CorpIdentity } from './corpTaxBookEsi.js';
import { POST_LINK_BUTTON } from './discordCommands.js';
import { removeDiscordInstall } from './discordInstallStore.js';
import { DEFAULT_DISCORD_FEATURES } from './discordInstallModel.js';
import type { DiscordInstall, DiscordServerLinkResult } from './discordInstallModel.js';
import { InteractionType, type Interaction } from './discordInteractions.js';
import {
  LINK_BUTTON_ID,
  linkButtonHandler,
  postLinkButtonHandler,
} from './discordLinkInteractions.js';
import {
  linkDiscordAccount,
  listDiscordLinks,
  listMyDiscordLinks,
  noteDiscordOwner,
  previewDiscordLink,
  setDiscordDmOff,
  unlinkDiscordAccount,
  type DiscordLinkDeps,
} from './discordLinkStore.js';
import { noteOfficers } from './discordGuildMember.js';
import { DISCORD_LINK_TTL_MS, discordLinkKey } from './discordLinkToken.js';
import { DiscordApiError } from './discordRest.js';
import type { Affiliation } from './sharedPopsEsi.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const OTHER_CORP = 98000002;
const APP = {
  id: '1584309525375094886',
  publicKey: 'k',
  botToken: 't',
  appUrl: 'https://dev.neocomdesk.com',
};
const GUILD = '900000000000000001';
const USER = '700000000000000001';
const OFFICER_CHANNEL = '800000000000000001';
const CHANNEL = '800000000000000009';
const ROLES = {
  corpMember: '600000000000000001',
  guestMiner: '600000000000000002',
  public: '600000000000000003',
};
const T0 = Date.parse('2026-12-20T12:00:00Z');
const KEY = discordLinkKey(Buffer.alloc(32, 3));

const DIRECTOR = 2;
const MAIN = 10;
const ALT = 11;
const STRANGER = 12;

let now = T0;
const calls: { method: string; path: string; body?: unknown }[] = [];
const affiliations = new Map<number, Affiliation>();
const identities = new Map<number, CorpIdentity>();
let failPath: RegExp | null = null;
let failStatus = 403;

const deps = (): DiscordLinkDeps => ({
  db,
  now: () => now,
  verifyToken: async (token) => {
    const id = Number(/^tok-(\d+)$/.exec(token)?.[1]);
    return {
      characterId: id,
      ownerHash: `h${id}`,
      name: `Pilot ${id}`,
      scopes: [ROLES_SCOPE],
      clientId: 'c',
    };
  },
  readIdentity: async (id) => {
    const identity = identities.get(id);
    if (!identity) throw new Error('no identity');
    return identity;
  },
  lookupCorporation: async (id) => identities.get(id)?.corporationId ?? 0,
  apps: [APP],
  log: () => undefined,
  rest: async (_app, method, path, body) => {
    calls.push({ method, path, body });
    if (failPath?.test(`${method} ${path}`))
      throw new DiscordApiError(failStatus, undefined, 'Discord refused');
    return null;
  },
  linkKey: () => KEY,
  affiliations: async (ids) =>
    new Map(
      ids.flatMap((id) => {
        const found = affiliations.get(id);
        return found ? [[id, found] as const] : [];
      })
    ),
});

const who = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });

const install = (over: Partial<DiscordInstall> = {}): DiscordInstall => ({
  guildId: GUILD,
  applicationId: APP.id,
  corporationId: CORP,
  channels: { officer: OFFICER_CHANNEL },
  roles: ROLES,
  features: DEFAULT_DISCORD_FEATURES,
  startedBy: { characterId: DIRECTOR, name: 'Pilot 2' },
  guildName: 'Mining Co',
  connectedByDiscordUserId: USER,
  connectedAt: T0,
  updatedAt: T0,
  ...over,
});

async function seed(over: Partial<DiscordInstall> = {}) {
  await db.doc(`corps/${CORP}/discord/install`).set(install(over));
  await db.doc(`discordGuilds/${GUILD}`).set({ corporationId: CORP, applicationId: APP.id });
}

const press = (over: Partial<Interaction> = {}): Interaction => ({
  type: InteractionType.Component,
  application_id: APP.id,
  guild_id: GUILD,
  channel_id: CHANNEL,
  member: { permissions: '0', user: { id: USER, username: 'ripley', global_name: 'Ripley' } },
  data: { custom_id: LINK_BUTTON_ID },
  ...over,
});

async function tokenFor(over: Partial<Interaction> = {}): Promise<string> {
  const res = await linkButtonHandler(deps())(press(over), APP);
  const components = res.data?.components as { components: { url: string }[] }[];
  const url = components[0]!.components[0]!.url;
  expect(url.startsWith(`${APP.appUrl}/discord/link/`)).toBe(true);
  return url.slice(`${APP.appUrl}/discord/link/`.length);
}

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(HttpsError);
    return String(((err as HttpsError).details as { reason?: string } | undefined)?.reason);
  }
  throw new Error('expected the call to fail');
}

const link = async (characterId: number, token: string) =>
  (await linkDiscordAccount(deps(), who(characterId), {
    accessToken: `tok-${characterId}`,
    token,
  })) as DiscordServerLinkResult;

const roleCalls = () =>
  calls
    .filter((c) => c.path.includes('/roles/'))
    .map((c) => `${c.method} ${c.path.split('/').pop()}`);

emulatorSuite('Discord Link (emulator)', () => {
  afterAll(clearEmulator);
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    calls.length = 0;
    affiliations.clear();
    identities.clear();
    failPath = null;
    failStatus = 403;
    identities.set(DIRECTOR, { corporationId: CORP, ceoId: 1, roles: ['Director'] });
    affiliations.set(MAIN, { corporationId: OTHER_CORP, allianceId: null });
    affiliations.set(ALT, { corporationId: CORP, allianceId: null });
    affiliations.set(STRANGER, { corporationId: OTHER_CORP, allianceId: null });
    await db
      .doc(`playerCharacters/${MAIN}`)
      .set({ characterId: MAIN, playerId: 'p1', ownerHash: `h${MAIN}`, provenAt: 'x' });
    await db
      .doc(`playerCharacters/${ALT}`)
      .set({ characterId: ALT, playerId: 'p1', ownerHash: `h${ALT}`, provenAt: 'x' });
    await db
      .doc('players/p1')
      .set({ id: 'p1', characterIds: [MAIN, ALT], uids: [], updatedAt: 'x' });
  });

  it('tells a member who is already linked how to change or unlink', async () => {
    await seed();
    await link(ALT, await tokenFor());
    const res = await linkButtonHandler(deps())(press(), APP);
    expect(String(res.data?.content)).toContain('You are linked');
    expect(String(res.data?.content)).toContain(`${APP.appUrl}/settings/discord`);
  });

  it('answers the button with a short-lived link only in a connected server', async () => {
    const away = await linkButtonHandler(deps())(press(), APP);
    expect(away.data).toMatchObject({ flags: 64 });
    expect(String(away.data?.content)).toContain('not connected');
    await seed();
    const token = await tokenFor();
    expect(await previewDiscordLink(deps(), token)).toEqual({
      discordName: 'Ripley',
      guildName: 'Mining Co',
      expiresAt: T0 + DISCORD_LINK_TTL_MS,
    });
    now = T0 + DISCORD_LINK_TTL_MS;
    expect(await reason(previewDiscordLink(deps(), token))).toBe('link-expired');
    expect(await reason(previewDiscordLink(deps(), `${token}x`))).toBe('bad-link');
  });

  it('posts the Link button only for a manager of a connected server', async () => {
    await seed();
    const post = postLinkButtonHandler(deps());
    const command = (permissions: string): Interaction => ({
      type: InteractionType.Command,
      application_id: APP.id,
      guild_id: GUILD,
      channel_id: CHANNEL,
      member: { permissions, user: { id: USER } },
      data: { name: 'neocomdesk', options: [{ name: POST_LINK_BUTTON }] },
    });
    expect(String((await post(command('0'), APP)).data?.content)).toContain('Manage Server');
    expect(calls).toEqual([]);
    const res = await post(command('32'), APP);
    expect(res.type).toBe(5);
    expect(calls).toEqual([]);
    expect(String((await res.followUp!()).data?.content)).toContain('Posted');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'POST', path: `/channels/${CHANNEL}/messages` });
    expect(JSON.stringify(calls[0]!.body)).toContain(`"custom_id":"${LINK_BUTTON_ID}"`);
  });

  it('says it cannot post when Discord refuses the channel, and fails on anything else', async () => {
    await seed();
    const post = postLinkButtonHandler(deps());
    const command: Interaction = {
      type: InteractionType.Command,
      application_id: APP.id,
      guild_id: GUILD,
      channel_id: CHANNEL,
      member: { permissions: '32', user: { id: USER } },
      data: { name: 'neocomdesk', options: [{ name: POST_LINK_BUTTON }] },
    };
    failPath = /^POST \/channels\//;
    failStatus = 403;
    const refused = await (await post(command, APP)).followUp!();
    expect(String(refused.data?.content)).toContain('cannot post in this channel');
    failStatus = 500;
    await expect((await post(command, APP)).followUp!()).rejects.toThrow();
  });

  it('gives the corp role when a proven alt is in the corporation, and stores no alt', async () => {
    await seed();
    const result = await link(MAIN, await tokenFor());
    expect(result).toMatchObject({ role: 'corpMember', renamed: true, roleSet: true, apply: null });
    const stored = (await db.doc(`discordLinks/${GUILD}:${USER}`).get()).data();
    expect(stored).toEqual({
      guildId: GUILD,
      discordUserId: USER,
      characterId: MAIN,
      ownerHash: `h${MAIN}`,
      role: 'corpMember',
      linkedAt: T0,
    });
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({
      path: `/guilds/${GUILD}/members/${USER}`,
      body: { nick: 'Pilot 10' },
    });
    expect(roleCalls()).toEqual([
      `PUT ${ROLES.corpMember}`,
      `DELETE ${ROLES.guestMiner}`,
      `DELETE ${ROLES.public}`,
    ]);
    const officers = await listDiscordLinks(
      deps(),
      who(DIRECTOR),
      parseBookCall({ corporationId: CORP, accessToken: `tok-${DIRECTOR}` })
    );
    expect(officers).toEqual([
      { discordUserId: USER, characterId: MAIN, role: 'corpMember', linkedAt: T0 },
    ]);
    expect(JSON.stringify(officers)).not.toContain(String(ALT));
  });

  it('gives Guest Miner to an outsider who mined here, Public otherwise, with a Vetting invite', async () => {
    await seed();
    await db.doc(`corps/${CORP}/vetting/settings`).set({ on: true });
    await db.doc(`corpTaxBookBilledBy/char:${STRANGER}`).set({ books: { [String(CORP)]: T0 } });
    const miner = await link(STRANGER, await tokenFor());
    expect(miner.role).toBe('guestMiner');
    expect(miner.apply?.corporationId).toBe(CORP);
    expect(miner.apply?.invite).toMatch(/^.{12}$/);
    await db.doc(`corpTaxBookBilledBy/char:${STRANGER}`).delete();
    const outsider = await link(STRANGER, await tokenFor());
    expect(outsider.role).toBe('public');
    expect(outsider.apply?.invite).toBe(miner.apply?.invite);
    const invites = (await db.doc(`corps/${CORP}/vetting/settings`).get()).data()?.invites;
    expect(invites).toHaveLength(1);
    expect(invites[0]).toMatchObject({ label: 'Discord', createdBy: { characterId: DIRECTOR } });
  });

  it('offers no Vetting invite again once officers revoke the Discord one', async () => {
    await seed({ roles: {} });
    await db.doc(`corps/${CORP}/vetting/settings`).set({ on: true });
    const first = await link(STRANGER, await tokenFor());
    const code = first.apply?.invite;
    expect(code).toMatch(/^.{12}$/);
    expect((await db.doc(`corps/${CORP}/discord/install`).get()).get('vettingInviteCode')).toBe(
      code
    );
    await db.doc(`corps/${CORP}/vetting/settings`).set({ on: true, invites: [] });
    expect((await link(STRANGER, await tokenFor())).apply).toBeNull();
    expect((await db.doc(`corps/${CORP}/vetting/settings`).get()).get('invites')).toEqual([]);
  });

  it('keeps one Discord account per Character in a server, and tells officers', async () => {
    await seed();
    const OTHER_USER = '700000000000000002';
    await link(MAIN, await tokenFor());
    calls.length = 0;
    await link(
      MAIN,
      await tokenFor({ member: { permissions: '0', user: { id: OTHER_USER, username: 'x' } } })
    );
    expect((await db.doc(`discordLinks/${GUILD}:${USER}`).get()).exists).toBe(false);
    expect((await db.doc(`discordLinks/${GUILD}:${OTHER_USER}`).get()).get('characterId')).toBe(
      MAIN
    );
    expect(calls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'DELETE',
          path: `/guilds/${GUILD}/members/${USER}/roles/${ROLES.corpMember}`,
        }),
      ])
    );
    const note = calls.find((c) => c.path === `/channels/${OFFICER_CHANNEL}/messages`);
    expect(JSON.stringify(note?.body)).toContain(`<@${USER}>`);
    expect(JSON.stringify(note?.body)).toContain(`<@${OTHER_USER}>`);
  });

  it('asks officers to take the roles by hand when Discord refuses for a displaced account', async () => {
    await seed();
    const OTHER_USER = '700000000000000002';
    await link(MAIN, await tokenFor());
    calls.length = 0;
    failPath = new RegExp(`DELETE .*members/${USER}/`);
    await link(
      MAIN,
      await tokenFor({ member: { permissions: '0', user: { id: OTHER_USER, username: 'x' } } })
    );
    const note = calls.find((c) => c.path === `/channels/${OFFICER_CHANNEL}/messages`);
    expect(JSON.stringify(note?.body)).toContain('could not take the roles');
  });

  it('marks links of a Character that logged in under a new owner', async () => {
    await seed();
    await link(MAIN, await tokenFor());
    expect(await noteDiscordOwner(db, MAIN, `h${MAIN}`)).toBe(0);
    expect(await noteDiscordOwner(db, MAIN, 'someone-else')).toBe(1);
    expect((await db.doc(`discordLinks/${GUILD}:${USER}`).get()).get('ownerChanged')).toBe(true);
    expect(await noteDiscordOwner(db, MAIN, 'someone-else')).toBe(0);
    await link(MAIN, await tokenFor());
    expect(
      (await db.doc(`discordLinks/${GUILD}:${USER}`).get()).get('ownerChanged')
    ).toBeUndefined();
  });

  it('cuts a long officer note to fit one Discord message', async () => {
    await seed();
    await noteOfficers(deps(), APP, install(), 'x'.repeat(5000));
    const note = calls.find((c) => c.path === `/channels/${OFFICER_CHANNEL}/messages`);
    expect(String((note?.body as { content: string }).content)).toHaveLength(1900);
  });

  it('sends no Vetting invite when the Install has it off or vetting is off', async () => {
    await seed({ features: { vettingInvite: false, popOre: false } });
    await db.doc(`corps/${CORP}/vetting/settings`).set({ on: true });
    expect((await link(STRANGER, await tokenFor())).apply).toBeNull();
    await seed();
    await db.doc(`corps/${CORP}/vetting/settings`).set({ on: false });
    expect((await link(STRANGER, await tokenFor())).apply).toBeNull();
  });

  it('keeps the Link and tells the officer channel when the bot cannot rename', async () => {
    await seed();
    failPath = /^PATCH /;
    const result = await link(MAIN, await tokenFor());
    expect(result).toMatchObject({ renamed: false, roleSet: true });
    expect((await db.doc(`discordLinks/${GUILD}:${USER}`).get()).exists).toBe(true);
    const note = calls.find((c) => c.path === `/channels/${OFFICER_CHANNEL}/messages`);
    expect(note?.body).toMatchObject({ allowed_mentions: { parse: [] } });
    expect(JSON.stringify(note?.body)).toContain('Pilot 10');
    expect(JSON.stringify(note?.body)).not.toContain('Pilot 11');
  });

  it('keeps the Link and sends no officer note when Discord fails for another reason', async () => {
    await seed();
    failPath = /^(PATCH|PUT) /;
    failStatus = 500;
    const result = await link(MAIN, await tokenFor());
    expect(result).toMatchObject({ renamed: false, roleSet: false });
    expect((await db.doc(`discordLinks/${GUILD}:${USER}`).get()).exists).toBe(true);
    expect(calls.some((c) => c.path === `/channels/${OFFICER_CHANNEL}/messages`)).toBe(false);
  });

  it('refuses a link once the server has left', async () => {
    await seed();
    const token = await tokenFor();
    await removeDiscordInstall(
      { ...deps() },
      who(DIRECTOR),
      parseBookCall({ corporationId: CORP, accessToken: `tok-${DIRECTOR}` })
    );
    expect(await reason(link(MAIN, token))).toBe('no-install');
  });

  it('turns each kind of DM off for my link and keeps it when I link again', async () => {
    await seed();
    await link(MAIN, await tokenFor());
    const off = (kind: unknown, value: unknown, id = MAIN) =>
      setDiscordDmOff(deps(), who(id), {
        accessToken: `tok-${id}`,
        guildId: GUILD,
        kind,
        off: value,
      });
    await off('srp', true);
    expect(await reason(off('fleet', true))).toBe('undefined');
    expect(await reason(off('srp', true, ALT))).toBe('not-linked');
    await link(MAIN, await tokenFor());
    const [mine] = await listMyDiscordLinks(deps(), who(MAIN), { accessToken: `tok-${MAIN}` });
    expect(mine?.dmOff).toEqual({ lateNotice: false, srp: true });
  });

  it('lists my links and unlinks, removing the managed roles', async () => {
    await seed();
    await link(MAIN, await tokenFor());
    const mine = await listMyDiscordLinks(deps(), who(MAIN), {
      accessToken: `tok-${MAIN}`,
    });
    expect(mine).toEqual([
      {
        guildId: GUILD,
        guildName: 'Mining Co',
        role: 'corpMember',
        linkedAt: T0,
        dmOff: { lateNotice: false, srp: false },
      },
    ]);
    expect(
      await listMyDiscordLinks(deps(), who(ALT), {
        accessToken: `tok-${ALT}`,
      })
    ).toEqual([]);
    calls.length = 0;
    await unlinkDiscordAccount(deps(), who(MAIN), {
      accessToken: `tok-${MAIN}`,
      guildId: GUILD,
    });
    expect((await db.doc(`discordLinks/${GUILD}:${USER}`).get()).exists).toBe(false);
    expect(roleCalls()).toEqual([
      `DELETE ${ROLES.corpMember}`,
      `DELETE ${ROLES.guestMiner}`,
      `DELETE ${ROLES.public}`,
    ]);
  });

  it("drops a server's Links with its Install", async () => {
    await seed();
    await link(MAIN, await tokenFor());
    await removeDiscordInstall(
      deps(),
      who(DIRECTOR),
      parseBookCall({ corporationId: CORP, accessToken: `tok-${DIRECTOR}` })
    );
    expect((await db.collection('discordLinks').get()).empty).toBe(true);
  });
});
