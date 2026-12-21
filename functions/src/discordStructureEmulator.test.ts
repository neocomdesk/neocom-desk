import { afterAll, beforeEach, expect, it } from 'vitest';
import { installRef } from './discordInstallStore.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { DISCORD_GUILDS } from './discordInstallTypes.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { esiAffiliations } from './sharedPopsEsi.js';
import { parseStructureAlert } from './discordStructureFeed.js';
import {
  DISCORD_TIMERS,
  postStructureAlertsToOfficers,
  runTimerReminders,
} from './discordStructureRun.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const STRUCT_CH = '800000000000000003';
const T0 = Date.parse('2026-12-20T12:00:00Z');
const TEXT =
  'shieldPercentage: 50.0\narmorPercentage: 100.0\nhullPercentage: 100.0\nsolarsystemID: 30000142\nstructureID: 1022000000001\nstructureTypeID: 35832\n';
const SHIELDS = `solarsystemID: 30000142\nstructureID: 1022000000001\nstructureTypeID: 35832\ntimeLeft: ${30 * 60_000 * 10_000}\n`;

let sent: { path: string; body: { content: string; allowed_mentions: unknown } }[] = [];
let now = T0;

const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = String(url);
  if (u.includes('characters/affiliation')) {
    const ids = JSON.parse(String(init?.body)) as number[];
    return Response.json(ids.map((id) => ({ character_id: id, corporation_id: CORP })));
  }
  if (u.includes('universe/names')) {
    return Response.json([
      { id: 35832, name: 'Astrahus', category: 'inventory_type' },
      { id: 30000142, name: 'Jita', category: 'solar_system' },
    ]);
  }
  return new Response('no', { status: 404 });
}) as typeof fetch;

const deps = (): DiscordFeedDeps => ({
  db,
  now: () => now,
  apps: [APP],
  affiliations: esiAffiliations(fetchImpl),
  log: () => undefined,
  fetchImpl,
  rest: async (_app, _method, path, body) => {
    sent.push({ path, body: body as never });
    return {};
  },
});

const alertOf = (type: string, text: string) =>
  parseStructureAlert({ notification_id: 1, type, timestamp: new Date(T0).toISOString(), text })!;

async function install(channels: DiscordInstall['channels']) {
  const value: DiscordInstall = {
    guildId: '900000000000000001',
    applicationId: APP.id,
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

emulatorSuite('structure alerts and timer reminders', () => {
  beforeEach(async () => {
    await clearEmulator();
    sent = [];
    now = T0;
  });
  afterAll(clearEmulator);

  it('posts one alert when two officers relay the same notification', async () => {
    await install({ structures: STRUCT_CH });
    const alert = alertOf('StructureUnderAttack', TEXT);
    await postStructureAlertsToOfficers(deps(), 111, [alert]);
    await postStructureAlertsToOfficers(deps(), 222, [alert]);
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe(`/channels/${STRUCT_CH}/messages`);
    expect(sent[0].body.allowed_mentions).toEqual({ parse: [] });
    expect(sent[0].body.content).toContain('Astrahus in Jita is under attack');
  });

  it('posts nothing and stores no timer without a structures channel', async () => {
    await install({ officer: STRUCT_CH });
    await postStructureAlertsToOfficers(deps(), 111, [alertOf('StructureLostShields', SHIELDS)]);
    expect(sent).toHaveLength(0);
    expect((await db.collection(DISCORD_TIMERS).get()).size).toBe(0);
  });

  it('reminds once before a reinforcement timer ends, and purges old timers', async () => {
    await install({ structures: STRUCT_CH });
    await postStructureAlertsToOfficers(deps(), 111, [alertOf('StructureLostShields', SHIELDS)]);
    await postStructureAlertsToOfficers(deps(), 222, [alertOf('StructureLostShields', SHIELDS)]);
    expect((await db.collection(DISCORD_TIMERS).get()).size).toBe(1);
    sent = [];
    expect(await runTimerReminders(deps())).toEqual({ reminded: 1, purged: 0 });
    expect(await runTimerReminders(deps())).toEqual({ reminded: 0, purged: 0 });
    expect((await db.collection(DISCORD_TIMERS).get()).size).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0].body.content).toContain('Reminder');
    await db
      .collection(DISCORD_TIMERS)
      .doc('old')
      .set({ endMs: T0 - 2 * 3_600_000 });
    expect(await runTimerReminders(deps())).toEqual({ reminded: 0, purged: 1 });
  });

  it('does not remind about a timer that is still far off', async () => {
    await install({ structures: STRUCT_CH });
    const far = SHIELDS.replace(String(30 * 60_000 * 10_000), String(5 * 3_600_000 * 10_000));
    await postStructureAlertsToOfficers(deps(), 111, [alertOf('StructureLostArmor', far)]);
    sent = [];
    expect(await runTimerReminders(deps())).toEqual({ reminded: 0, purged: 0 });
    expect(sent).toHaveLength(0);
  });
});
