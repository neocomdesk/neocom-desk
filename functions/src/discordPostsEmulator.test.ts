import { afterAll, beforeEach, expect, it, vi } from 'vitest';
import { installRef } from './discordInstallStore.js';
import { DISCORD_GUILDS } from './discordInstallTypes.js';
import type { DiscordInstall } from './discordInstallModel.js';
import { postFleetOpToDiscord } from './discordFleetOpPost.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { runPopPosts } from './discordPopRun.js';
import type { FleetOpHeader } from './fleetModel.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const CORP = 98000001;
const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const POPS_CH = '800000000000000003';
const OPS_CH = '800000000000000004';
const T0 = Date.parse('2026-12-20T12:00:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

let sent: {
  path: string;
  content: string;
  mentions: unknown;
  components?: unknown;
  body: string;
}[] = [];

const deps = (): DiscordFeedDeps => ({
  db,
  now: () => T0,
  apps: [APP],
  affiliations: async () => new Map(),
  log: () => undefined,
  rest: async (_app, _method, path, body) => {
    const b = body as { content: string; allowed_mentions: unknown; components?: unknown };
    sent.push({
      path,
      content: b.content,
      mentions: b.allowed_mentions,
      components: b.components,
      body: JSON.stringify(body),
    });
    return {};
  },
});

const JITA_SELL = 500;

const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = String(url);
  if (u.includes('fuzzwork')) {
    return Response.json({ '45490': { sell: { min: JITA_SELL, orderCount: 3 } } });
  }
  if (u.endsWith('/latest/')) return Response.json({ release: 'r1' });
  if (u.includes('/mapMoons/')) {
    return Response.json({ solarSystemID: 30001, celestialIndex: 4, orbitIndex: 2 });
  }
  if (u.includes('universe/names')) {
    const ids = JSON.parse(String(init?.body ?? '[]')) as number[];
    return Response.json(
      ids.map((id) =>
        id === 30001
          ? { id, name: 'Efa', category: 'solar_system' }
          : { id, name: 'Bitumens', category: 'inventory_type' }
      )
    );
  }
  return new Response('no', { status: 404 });
}) as typeof fetch;

async function install(popOre: boolean, channels: DiscordInstall['channels']) {
  const value: DiscordInstall = {
    guildId: '900000000000000001',
    applicationId: APP.id,
    corporationId: CORP,
    channels,
    roles: {},
    features: { vettingInvite: true, popOre },
    startedBy: { characterId: 1, name: 'D' },
    connectedByDiscordUserId: '7',
    connectedAt: T0,
    updatedAt: T0,
  };
  await installRef(db, CORP).set(value);
  await db.collection(DISCORD_GUILDS).doc(value.guildId).set({ corporationId: CORP });
}

async function extraction(id: string, over: Record<string, unknown> = {}) {
  await db
    .collection('corps')
    .doc(String(CORP))
    .collection('extractions')
    .doc(id)
    .set({
      structureId: 1,
      moonId: 40000001,
      extractionStartTime: iso(T0 - 3 * 86_400_000),
      chunkArrivalTime: iso(T0 - 60_000),
      naturalDecayTime: iso(T0 + 3 * 3_600_000),
      oreLines: [{ typeId: 45490, quantity: 1000, valueIsk: 9e9 }],
      ...over,
    });
}

beforeEach(async () => {
  await clearEmulator();
  sent = [];
  await db.collection('corps').doc(String(CORP)).set({ active: true });
});
afterAll(clearEmulator);

const popDeps = () => ({ ...deps(), fetchImpl });

emulatorSuite('moon pop posts', () => {
  it('posts a pop once, without ore or ISK by default', async () => {
    await install(false, { pops: POPS_CH });
    await extraction('x1');
    await runPopPosts(popDeps());
    await runPopPosts(popDeps());
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe(`/channels/${POPS_CH}/messages`);
    expect(sent[0].mentions).toEqual({ parse: [] });
    expect(sent[0].body).toContain('Efa IV - Moon 2');
    expect(sent[0].body).not.toContain('Bitumens');
    expect(sent[0].body).not.toMatch(/ISK|9000000000|types\/45490/i);
  });

  it('lists ore names and their Jita value when the Install turns popOre on', async () => {
    await install(true, { pops: POPS_CH });
    await extraction('x1');
    await runPopPosts(popDeps());
    expect(sent[0].body).toContain('"value":"Bitumens"');
    expect(sent[0].body).toContain('500K ISK (Jita sell)');
    expect(sent[0].body).toContain('types/45490/icon');
  });

  it('leaves the value out, rather than understating it, when one ore has no price', async () => {
    await install(true, { pops: POPS_CH });
    await extraction('x1', {
      oreLines: [
        { typeId: 45490, quantity: 1000 },
        { typeId: 45491, quantity: 1000 },
      ],
    });
    await runPopPosts(popDeps());
    expect(sent[0].body).toContain('"value":"Bitumens, Bitumens"');
    expect(sent[0].body).not.toMatch(/ISK/);
  });

  it('skips pops not yet ready, long past, cancelled or owned by another corporation', async () => {
    await install(false, { pops: POPS_CH });
    await extraction('future', { chunkArrivalTime: iso(T0 + 3_600_000) });
    await extraction('old', { chunkArrivalTime: iso(T0 - 3 * 86_400_000) });
    await extraction('cancelled', { cancelledAt: iso(T0 - 1000) });
    await extraction('foreign', { sourceCorporationId: 98000999 });
    await runPopPosts(popDeps());
    expect(sent).toHaveLength(0);
  });

  it('posts nothing without a pops channel or an active book', async () => {
    await install(false, { officer: OPS_CH });
    await extraction('x1');
    await runPopPosts(popDeps());
    await install(false, { pops: POPS_CH });
    await db.collection('corps').doc(String(CORP)).set({ active: false });
    await runPopPosts(popDeps());
    expect(sent).toHaveLength(0);
  });
});

const header = (over: Partial<FleetOpHeader> = {}): FleetOpHeader => ({
  name: 'Roam',
  type: 'combat',
  audience: { kind: 'corp', id: String(CORP), name: 'Corp' },
  startsAt: T0 + 3_600_000,
  formUp: 'Efa',
  briefing: '',
  calendarEventId: null,
  fits: [],
  takesSignUps: true,
  hasWaitlist: true,
  pilotLimit: 10,
  bossId: 1,
  fleetId: null,
  startedAt: null,
  endedAt: null,
  ...over,
});

emulatorSuite('Fleet Op posts', () => {
  it('posts a corporation op once, however often it is republished', async () => {
    await install(false, { fleetOps: OPS_CH });
    await postFleetOpToDiscord(deps(), 'op1', header(), null);
    await postFleetOpToDiscord(deps(), 'op1', header(), null);
    expect(sent).toHaveLength(1);
    expect(sent[0].path).toBe(`/channels/${OPS_CH}/messages`);
    expect(sent[0].mentions).toEqual({ parse: [] });
    expect(sent[0].body).toContain('"url":"https://neocomdesk.com/fleets/op1"');
    expect(sent[0].content).not.toContain('http');
    expect(JSON.stringify(sent[0].components)).toContain('rsvp:op1:coming');
  });

  it('names the FC, the hulls and whether the corporation runs SRP', async () => {
    await install(false, { fleetOps: OPS_CH });
    await db
      .collection('corps')
      .doc(String(CORP))
      .collection('srp')
      .doc('settings')
      .set({ enabled: true });
    const fit = {
      id: 'f',
      name: 'F',
      shipTypeId: 621,
      role: 'dps' as const,
      wanted: null,
      eft: '',
    };
    await postFleetOpToDiscord(
      { ...deps(), fetchImpl },
      'op4',
      header({ fits: [fit, { ...fit, id: 'g' }] }),
      null,
      'Boss Pilot'
    );
    expect(sent[0].body).toContain('"name":"FC","value":"Boss Pilot"');
    expect(sent[0].body).toContain('"name":"Fits","value":"Bitumens"');
    expect(sent[0].body).toContain('"name":"SRP","value":"Offered"');
    expect(sent[0].body).toContain('types/621/render');
  });

  it('still posts when the name lookup and the SRP setting cannot be read', async () => {
    await install(false, { fleetOps: OPS_CH });
    const real = db.collection.bind(db);
    const spy = vi.spyOn(db, 'collection').mockImplementation((path) => {
      const collection = real(path);
      if (path !== 'corps') return collection;
      const unreadable = {
        collection: (sub: string) =>
          sub === 'srp'
            ? { doc: () => ({ get: () => Promise.reject(new Error('unavailable')) }) }
            : collection.doc(String(CORP)).collection(sub),
      };
      return { doc: () => unreadable } as unknown as ReturnType<typeof real>;
    });
    const broken = {
      ...deps(),
      fetchImpl: (async () => {
        throw new Error('unavailable');
      }) as typeof fetch,
    };
    const fit = {
      id: 'f',
      name: 'F',
      shipTypeId: 621,
      role: 'dps' as const,
      wanted: null,
      eft: '',
    };
    await postFleetOpToDiscord(broken, 'op5', header({ fits: [fit] }), null, 'Boss Pilot');
    spy.mockRestore();
    expect(sent).toHaveLength(1);
    expect(sent[0].body).not.toContain('"name":"Fits"');
  });

  it('adds no RSVP buttons to an op that takes no sign-ups', async () => {
    await install(false, { fleetOps: OPS_CH });
    await postFleetOpToDiscord(deps(), 'op3', header({ takesSignUps: false }), null);
    expect(sent[0].components).toBeUndefined();
  });

  it('posts an alliance op to the creator corporation', async () => {
    await install(false, { fleetOps: OPS_CH });
    const alliance = header({ audience: { kind: 'alliance', id: '99000001', name: 'A' } });
    await postFleetOpToDiscord(deps(), 'op2', alliance, CORP);
    expect(sent).toHaveLength(1);
  });

  it('never posts a skipped, ended, link or private op', async () => {
    await install(false, { fleetOps: OPS_CH });
    await postFleetOpToDiscord(deps(), 'a', header({ discordSkip: true }), null);
    await postFleetOpToDiscord(deps(), 'b', header({ endedAt: T0 }), null);
    await postFleetOpToDiscord(
      deps(),
      'c',
      header({ audience: { kind: 'link', id: null, name: 'Link' } }),
      CORP
    );
    await postFleetOpToDiscord(
      deps(),
      'd',
      { ...header(), audience: { kind: 'private', id: null, name: 'Me' } } as never,
      CORP
    );
    expect(sent).toHaveLength(0);
  });
});
