import { HttpsError } from 'firebase-functions/v2/https';
import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { parseBookCall } from './corpTaxBook.js';
import { ROLES_SCOPE, type CorpIdentity } from './corpTaxBookEsi.js';
import {
  connectCommandHandler,
  disconnectButtonHandler,
  disconnectCommandHandler,
} from './discordCommands.js';
import { connectDiscordGuild, disconnectDiscordGuild } from './discordInstallStore.js';
import {
  DISCORD_CLAIM_TTL_MS,
  getDiscordInstall,
  listDiscordGuild,
  recordGuildName,
  removeDiscordInstall,
  saveDiscordInstall,
  startDiscordInstall,
  type DiscordInstallDeps,
} from './discordInstallStore.js';
import { DiscordApiError } from './discordRest.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const OTHER_CORP = 98000002;
const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const GUILD = '900000000000000001';
const USER = '700000000000000001';
const T0 = Date.parse('2026-12-20T12:00:00Z');

let now = T0;
const identities = new Map<number, CorpIdentity>();
const calls: string[] = [];
const logs: string[] = [];
let failRest = false;
let failGuild: number | null = null;
let botGuilds: { id: string }[] = [];

const deps = (): DiscordInstallDeps => ({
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
  log: (message) => void logs.push(message),
  rest: async (_app, method, path) => {
    calls.push(`${method} ${path}`);
    if (failRest) throw new DiscordApiError(path.startsWith('/users') ? 500 : 404, undefined, 'x');
    if (path.startsWith('/users/@me/guilds?')) return botGuilds;
    if (failGuild !== null && path.startsWith(`/guilds/${GUILD}/`)) {
      throw new DiscordApiError(failGuild, 50001, 'Missing Access');
    }
    if (path === `/guilds/${GUILD}`) return { id: GUILD, name: 'Fetched Name' };
    if (path.endsWith('/channels')) {
      return [
        { id: '800000000000000001', name: 'officers', type: 0, position: 1 },
        { id: '800000000000000002', name: 'voice', type: 2, position: 0 },
      ];
    }
    if (path.endsWith('/roles')) {
      return [
        { id: GUILD, name: '@everyone', position: 0 },
        { id: '600000000000000001', name: 'Corp', position: 2 },
        { id: '600000000000000002', name: 'Bot', managed: true, position: 3 },
      ];
    }
    return null;
  },
});

const DIRECTOR = 2;
const ACCOUNTANT = 3;
const OTHER_DIRECTOR = 4;
const who = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const call = (id: number, corporationId = CORP) =>
  parseBookCall({ corporationId, accessToken: `tok-${id}` });

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(HttpsError);
    return String(((err as HttpsError).details as { reason?: string } | undefined)?.reason);
  }
  throw new Error('expected the call to fail');
}

async function otherCode() {
  identities.set(OTHER_DIRECTOR, { corporationId: OTHER_CORP, ceoId: 1, roles: ['Director'] });
  const started = await startDiscordInstall(
    deps(),
    who(OTHER_DIRECTOR),
    call(OTHER_DIRECTOR, OTHER_CORP),
    APP.id
  );
  return started.code;
}

async function connected() {
  const started = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
  await connectDiscordGuild(deps(), {
    code: started.code,
    guildId: GUILD,
    applicationId: APP.id,
    discordUserId: USER,
  });
}

emulatorSuite('Discord install (emulator)', () => {
  afterAll(clearEmulator);
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    calls.length = 0;
    logs.length = 0;
    failRest = false;
    failGuild = null;
    botGuilds = [];
    identities.clear();
    identities.set(DIRECTOR, { corporationId: CORP, ceoId: 1, roles: ['Director'] });
    identities.set(ACCOUNTANT, { corporationId: CORP, ceoId: 1, roles: ['Accountant'] });
  });

  it('disconnects from Discord through the button on the refused connect', async () => {
    await connected();
    const press = (custom_id?: string) => ({
      type: 3,
      application_id: APP.id,
      guild_id: GUILD,
      member: { permissions: '32', user: { id: USER } },
      data: custom_id
        ? { custom_id }
        : { name: 'neocomdesk', options: [{ name: 'connect', options: [] as never[] }] },
    });
    const offer = await disconnectCommandHandler(db)(press(), APP);
    expect(offer.data).toMatchObject({
      components: [{ components: [{ custom_id: `disconnect:${CORP}` }] }],
    });
    const refused = await connectCommandHandler(db, () => now)(
      {
        ...press(),
        data: {
          name: 'neocomdesk',
          options: [{ name: 'connect', options: [{ name: 'code', value: await otherCode() }] }],
        },
      },
      APP
    );
    expect(refused.data).toMatchObject({
      components: [{ components: [{ custom_id: `disconnect:${CORP}` }] }],
    });
    const stale = await disconnectButtonHandler(db)(press(`disconnect:${OTHER_CORP}`), APP);
    expect(String(stale.data?.content)).toContain('already gone');
    const done = await disconnectButtonHandler(db)(press(`disconnect:${CORP}`), APP);
    expect(String(done.data?.content)).toContain('Disconnected');
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install).toBeNull();
    await connected();
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install).not.toBeNull();
  });

  it('frees a server whose Install is already gone', async () => {
    await connected();
    await db.doc(`corps/${CORP}/discord/install`).delete();
    expect(await disconnectDiscordGuild(db, GUILD, CORP)).toBe(true);
    await connected();
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install).not.toBeNull();
  });

  it('starts only for a Director and for a known application', async () => {
    expect(
      await reason(startDiscordInstall(deps(), who(ACCOUNTANT), call(ACCOUNTANT), APP.id))
    ).toBe('role-required');
    await expect(
      startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), 'nope')
    ).rejects.toThrow();
    const started = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
    expect(started.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(started.expiresAt).toBe(T0 + DISCORD_CLAIM_TTL_MS);
    expect(started.installUrl).toContain(`client_id=${APP.id}`);
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).pending?.code).toBe(
      started.code
    );
  });

  it('keeps one live code per corporation', async () => {
    const first = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
    const second = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
    const result = await connectDiscordGuild(deps(), {
      code: first.code,
      guildId: GUILD,
      applicationId: APP.id,
      discordUserId: USER,
    });
    expect(result.status).toBe('bad-code');
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).pending?.code).toBe(
      second.code
    );
  });

  it('connects once, creates the install and the guild index, and spends the code', async () => {
    const started = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
    const input = {
      code: started.code.toLowerCase(),
      guildId: GUILD,
      applicationId: APP.id,
      discordUserId: USER,
    };
    expect(await connectDiscordGuild(deps(), input)).toEqual({
      status: 'connected',
      corporationId: CORP,
      guildId: GUILD,
    });
    const view = await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR));
    expect(view.pending).toBeNull();
    expect(view.install).toMatchObject({
      guildId: GUILD,
      corporationId: CORP,
      applicationId: APP.id,
      connectedByDiscordUserId: USER,
      startedBy: { characterId: DIRECTOR },
      features: { vettingInvite: true, popOre: false },
    });
    expect((await db.collection('discordGuilds').doc(GUILD).get()).data()).toMatchObject({
      corporationId: CORP,
    });
    expect((await connectDiscordGuild(deps(), input)).status).toBe('bad-code');
  });

  it('refuses an expired code, another bot’s code, a taken server and a taken corporation', async () => {
    const stale = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
    now += DISCORD_CLAIM_TTL_MS;
    expect(
      (
        await connectDiscordGuild(deps(), {
          code: stale.code,
          guildId: GUILD,
          applicationId: APP.id,
          discordUserId: USER,
        })
      ).status
    ).toBe('expired');

    const fresh = await startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id);
    expect(
      (
        await connectDiscordGuild(deps(), {
          code: fresh.code,
          guildId: GUILD,
          applicationId: 'other',
          discordUserId: USER,
        })
      ).status
    ).toBe('wrong-app');

    await connected();
    identities.set(9, { corporationId: OTHER_CORP, ceoId: 9, roles: [] });
    const another = await startDiscordInstall(deps(), who(9), call(9, OTHER_CORP), APP.id);
    expect(
      (
        await connectDiscordGuild(deps(), {
          code: another.code,
          guildId: GUILD,
          applicationId: APP.id,
          discordUserId: USER,
        })
      ).status
    ).toBe('guild-taken');

    await db
      .collection('discordInstallClaims')
      .doc('ZZZZ2222')
      .set({
        corporationId: CORP,
        applicationId: APP.id,
        startedBy: { characterId: DIRECTOR, name: 'D' },
        createdAt: now,
        expiresAt: now + DISCORD_CLAIM_TTL_MS,
      });
    expect(
      (
        await connectDiscordGuild(deps(), {
          code: 'ZZZZ2222',
          guildId: '900000000000000002',
          applicationId: APP.id,
          discordUserId: USER,
        })
      ).status
    ).toBe('corporation-taken');
  });

  it('lists only text channels and unmanaged roles, and saves only ids from the server', async () => {
    await connected();
    const guild = await listDiscordGuild(deps(), who(DIRECTOR), call(DIRECTOR));
    expect(guild.channels).toEqual([{ id: '800000000000000001', name: 'officers' }]);
    expect(guild.roles).toEqual([{ id: '600000000000000001', name: 'Corp' }]);

    const saved = await saveDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), {
      channels: { officer: '800000000000000001' },
      roles: { corpMember: '600000000000000001' },
      features: { popOre: true },
    });
    expect(saved.channels).toEqual({ officer: '800000000000000001' });
    expect(saved.features).toEqual({ vettingInvite: true, popOre: true });

    expect(
      await reason(
        saveDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), {
          channels: { pops: '800000000000000099' },
        })
      )
    ).toBe('not-in-server');
    expect(
      await reason(
        saveDiscordInstall(deps(), who(ACCOUNTANT), call(ACCOUNTANT), {
          features: { popOre: false },
        })
      )
    ).toBe('role-required');
  });

  it('removes the install and the guild index and has the bot leave', async () => {
    await connected();
    await removeDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR));
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install).toBeNull();
    expect((await db.collection('discordGuilds').doc(GUILD).get()).exists).toBe(false);
    expect(calls).toContain(`DELETE /users/@me/guilds/${GUILD}`);
    expect(await reason(listDiscordGuild(deps(), who(DIRECTOR), call(DIRECTOR)))).toBe(
      'no-install'
    );
  });

  it('will not start a second install while one is connected', async () => {
    await connected();
    expect(await reason(startDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR), APP.id))).toBe(
      'already-installed'
    );
  });

  it('drops the install and frees the server when the bot is no longer in it', async () => {
    await connected();
    failGuild = 403;
    botGuilds = [{ id: '900000000000000099' }];
    expect(await reason(listDiscordGuild(deps(), who(DIRECTOR), call(DIRECTOR)))).toBe(
      'bot-removed'
    );
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install).toBeNull();
    expect((await db.collection('discordGuilds').doc(GUILD).get()).exists).toBe(false);
  });

  it('removes the install even when the bot cannot leave, and says so in the log', async () => {
    await connected();
    failRest = true;
    await removeDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR));
    expect((await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install).toBeNull();
    expect(logs).toEqual(['Discord bot could not leave a server']);
  });

  it('keeps the install when the bot is still in the server but lacks a permission', async () => {
    await connected();
    failGuild = 403;
    botGuilds = [{ id: GUILD }];
    expect(await reason(listDiscordGuild(deps(), who(DIRECTOR), call(DIRECTOR)))).toBe(
      'bot-lacks-permission'
    );
    expect((await db.collection('discordGuilds').doc(GUILD).get()).exists).toBe(true);
    expect(calls).toContain(`GET /users/@me/guilds?after=900000000000000000&limit=1`);
  });

  it('keeps the install on a 404 while the bot is still in the server', async () => {
    await connected();
    failGuild = 404;
    botGuilds = [{ id: GUILD }];
    await expect(listDiscordGuild(deps(), who(DIRECTOR), call(DIRECTOR))).rejects.toBeTruthy();
    expect((await db.collection('discordGuilds').doc(GUILD).get()).exists).toBe(true);
  });

  it('keeps the install when Discord cannot say whether the bot is still there', async () => {
    await connected();
    failGuild = 404;
    failRest = false;
    botGuilds = null as unknown as { id: string }[];
    await expect(listDiscordGuild(deps(), who(DIRECTOR), call(DIRECTOR))).rejects.toBeTruthy();
    expect((await db.collection('discordGuilds').doc(GUILD).get()).exists).toBe(true);
  });

  it('reads the server name on the first settings load after connecting', async () => {
    await connected();
    const view = await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR));
    expect(view.install?.guildName).toBe('Fetched Name');
    expect((await db.doc(`corps/${CORP}/discord/install`).get()).get('guildName')).toBe(
      'Fetched Name'
    );
    calls.length = 0;
    await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR));
    expect(calls).not.toContain(`GET /guilds/${GUILD}`);
  });

  it('records the server name for the Director to see', async () => {
    await connected();
    await recordGuildName(deps(), CORP, 'Pizza Corp');
    expect(
      (await getDiscordInstall(deps(), who(DIRECTOR), call(DIRECTOR))).install?.guildName
    ).toBe('Pizza Corp');
  });
});
