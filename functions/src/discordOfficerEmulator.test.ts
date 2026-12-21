import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installRef, resolveFeedTarget } from './discordInstallStore.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { DISCORD_GUILDS } from './discordInstallTypes.js';
import { DiscordApiError } from './discordRest.js';
import {
  DISCORD_FEED_STATS,
  DISCORD_POSTS,
  POST_RETENTION_MS,
  postOnce,
  purgeDiscordPosts,
  type DiscordFeedDeps,
} from './discordOfficerPost.js';
import {
  DISCORD_KILL_FEED,
  postApplicationsToOfficers,
  postClaimToOfficers,
  runKillFeed,
} from './discordOfficerRun.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const OFFICER_CH = '800000000000000001';
const KILLS_CH = '800000000000000002';
const T0 = Date.parse('2026-12-20T12:00:00Z');

let sent: {
  path: string;
  body: { content: string; allowed_mentions: unknown; embeds?: unknown };
}[] = [];
let failWith: DiscordApiError | Error | null = null;
const logs: string[] = [];

const deps = (over: Partial<DiscordFeedDeps> = {}): DiscordFeedDeps => ({
  db,
  now: () => T0,
  apps: [APP],
  affiliations: async () => new Map(),
  log: (m) => void logs.push(m),
  sleep: async () => undefined,
  rest: async (_app, _method, path, body) => {
    if (failWith) throw failWith;
    sent.push({ path, body: body as never });
    return {};
  },
  ...over,
});

async function install(channels: DiscordInstall['channels'], applicationId = APP.id) {
  const value: DiscordInstall = {
    guildId: '900000000000000001',
    applicationId,
    corporationId: CORP,
    channels,
    roles: {},
    features: { vettingInvite: true, popOre: false },
    startedBy: { characterId: 1, name: 'D' },
    connectedByDiscordUserId: '7',
    connectedAt: T0,
    updatedAt: T0,
  };
  await installRef(db, CORP).set(value);
  await db.collection(DISCORD_GUILDS).doc(value.guildId).set({ corporationId: CORP });
}

async function post(key: string, content = 'x') {
  const target = await resolveFeedTarget(deps(), CORP, 'officer');
  return target ? postOnce(deps(), target, 'officer', key, content) : 'skipped';
}

beforeEach(async () => {
  await clearEmulator();
  sent = [];
  failWith = null;
  logs.length = 0;
});
afterEach(() => vi.unstubAllEnvs());
afterAll(clearEmulator);

emulatorSuite('officer feed posting', () => {
  it('posts once per key, even when two instances race', async () => {
    await install({ officer: OFFICER_CH });
    const results = await Promise.all([post('k1', 'hello'), post('k1', 'hello')]);
    expect(results.sort()).toEqual(['duplicate', 'sent']);
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe(`/channels/${OFFICER_CH}/messages`);
    expect(sent[0].body.allowed_mentions).toEqual({ parse: [] });
  });

  it('skips a corporation with no install or channel', async () => {
    expect(await post('k')).toBe('skipped');
    await install({ kills: KILLS_CH });
    expect(await post('k')).toBe('skipped');
    await install({ officer: OFFICER_CH }, '999');
    expect(await post('k')).toBe('skipped');
    expect(sent).toHaveLength(0);
  });

  it('resolves the feed target with the link base of the bot app, then APP_URL', async () => {
    await install({ officer: OFFICER_CH });
    const dev = { ...APP, appUrl: 'https://dev.neocomdesk.com' };
    expect(await resolveFeedTarget(deps({ apps: [dev] }), CORP, 'officer')).toMatchObject({
      app: dev,
      channelId: OFFICER_CH,
      appUrl: 'https://dev.neocomdesk.com',
      install: { corporationId: CORP },
    });
    vi.stubEnv('APP_URL', 'https://staging.neocomdesk.com');
    expect((await resolveFeedTarget(deps(), CORP, 'officer'))?.appUrl).toBe(
      'https://staging.neocomdesk.com'
    );
    expect(await resolveFeedTarget(deps(), CORP, 'kills')).toBeNull();
  });

  it('counts a 403 or 404 and does not throw or retry', async () => {
    await install({ officer: OFFICER_CH });
    failWith = new DiscordApiError(404, 10003, 'Unknown Channel');
    expect(await post('k')).toBe('channel-gone');
    expect(await post('k')).toBe('duplicate');
    const stats = (await db.collection(DISCORD_FEED_STATS).doc(String(CORP)).get()).data();
    expect(stats?.officerChannelFailures).toBe(1);
  });

  it('lets a transient failure retry later', async () => {
    await install({ officer: OFFICER_CH });
    failWith = new DiscordApiError(500, undefined, 'boom');
    expect(await post('k')).toBe('failed');
    failWith = null;
    expect(await post('k')).toBe('sent');
  });

  it('purges old post records only', async () => {
    await db
      .collection(DISCORD_POSTS)
      .doc('old')
      .set({ at: T0 - POST_RETENTION_MS - 1 });
    await db.collection(DISCORD_POSTS).doc('new').set({ at: T0 });
    expect(await purgeDiscordPosts(db, T0)).toBe(1);
    expect((await db.collection(DISCORD_POSTS).get()).size).toBe(1);
  });
});

emulatorSuite('officer feed events', () => {
  const NAMES = [
    { id: 91000001, name: 'Applicant One', category: 'character' },
    { id: 587, name: 'Rifter', category: 'inventory_type' },
  ];
  const esiReads: string[] = [];
  const fetchImpl = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes('universe/names')) return Response.json(NAMES);
    if (u.includes('zkillboard.com/api/losses/corporationID')) {
      return Response.json([
        { killmail_id: 40, zkb: { hash: 'd', totalValue: 5e6 } },
        { killmail_id: 30, zkb: { hash: 'c', totalValue: 5e6 } },
        { killmail_id: 20, zkb: { hash: 'b', totalValue: 5e6 } },
        { killmail_id: 10, zkb: { hash: 'a', totalValue: 5e6 } },
      ]);
    }
    if (u.includes('/killmails/')) {
      const corporationId = u.includes('/killmails/40/') ? CORP + 1 : CORP;
      esiReads.push(u);
      const ageDays = u.includes('/killmails/10/') ? 60 : u.includes('/killmails/20/') ? 2 : 1;
      return Response.json({
        victim: { character_id: 91000001, corporation_id: corporationId, ship_type_id: 587 },
        solar_system_id: 1,
        killmail_time: new Date(T0 - ageDays * 86_400_000).toISOString(),
      });
    }
    return new Response('no', { status: 404 });
  }) as typeof fetch;

  it('posts one application per applicant across officers, with no report content', async () => {
    await install({ officer: OFFICER_CH });
    const app = { corporationId: CORP, applicantId: 91000001, atMs: T0 };
    await postApplicationsToOfficers(deps({ fetchImpl }), [app, { ...app, atMs: T0 + 3000 }]);
    await postApplicationsToOfficers(deps({ fetchImpl }), [app]);
    expect(sent).toHaveLength(1);
    expect(sent[0].body.content).toBe(
      'New applicant Applicant One. Review vetting in Neocom Desk: https://neocomdesk.com/corp/vetting'
    );
  });

  it('posts a claim summary with a link', async () => {
    await install({ officer: OFFICER_CH });
    const claim = { killmailId: 77, pilotName: 'Pilot', hullTypeId: 587, amount: 3e7 };
    await postClaimToOfficers(deps({ fetchImpl }), CORP, claim);
    await postClaimToOfficers(deps({ fetchImpl }), CORP, claim);
    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0].body)).toContain('Rifter');
    expect(JSON.stringify(sent[0].body)).toContain('/corp/srp?claim=77');
    expect(sent[0].body.content).not.toContain('http');
  });

  it('baselines the loss feed, then posts only newer losses of this corporation once', async () => {
    await install({ kills: KILLS_CH });
    await runKillFeed(deps({ fetchImpl }));
    expect(sent).toHaveLength(0);
    expect(
      (await db.collection(DISCORD_KILL_FEED).doc(String(CORP)).get()).data()?.lastKillmailId
    ).toBe(40);
    await db.collection(DISCORD_KILL_FEED).doc(String(CORP)).set({ lastKillmailId: 20 });
    await runKillFeed(deps({ fetchImpl }));
    await db.collection(DISCORD_KILL_FEED).doc(String(CORP)).set({ lastKillmailId: 20 });
    await runKillFeed(deps({ fetchImpl }));
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe(`/channels/${KILLS_CH}/messages`);
    expect(sent[0].body.content).toContain('Loss:');
    expect(JSON.stringify(sent[0].body)).toContain('?info=killmail-30-c');
    expect(
      (await db.collection(DISCORD_KILL_FEED).doc(String(CORP)).get()).data()?.lastKillmailId
    ).toBe(40);
  });

  it('records this corporation losses inside the window, once, with no kills channel set', async () => {
    await install({ officer: OFFICER_CH });
    await runKillFeed(deps({ fetchImpl }));
    const stored = await db
      .collection('corps')
      .doc(String(CORP))
      .collection('detectedLosses')
      .get();
    expect(stored.docs.map((d) => d.id).sort()).toEqual(['20', '30']);
    expect(stored.docs.find((d) => d.id === '30')?.data()).toMatchObject({
      hash: 'c',
      victimCharacterId: 91000001,
      hullTypeId: 587,
      solarSystemId: 1,
      value: 5e6,
      source: 'zkillboard',
    });
    expect(sent).toHaveLength(0);
    const reads = esiReads.length;
    await runKillFeed(deps({ fetchImpl }));
    expect(esiReads.length - reads).toBe(0);
    expect(
      (await db.collection(DISCORD_KILL_FEED).doc(String(CORP)).get()).data()?.recordedFloorId
    ).toBe(10);
  });

  it('keeps going after one corporation breaks', async () => {
    await install({ kills: KILLS_CH });
    const broken = (async () => {
      throw new Error('network');
    }) as unknown as typeof fetch;
    await expect(runKillFeed(deps({ fetchImpl: broken }))).resolves.toEqual({ corporations: 1 });
  });
});
