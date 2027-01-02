import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { channelAlertHandlers } from './discordAlertCommands.js';
import { RUN_BUDGET_MS, runChannelAlerts } from './discordAlertRun.js';
import { DISCORD_CHANNEL_ALERTS, MAX_ALERTS } from './discordAlertStore.js';
import {
  InteractionType,
  type Interaction,
  type InteractionOption,
  type InteractionResponse,
} from './discordInteractions.js';
import { createPublicMarket } from './discordMarketCommands.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { DiscordApiError } from './discordRest.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const APP = { id: '1584309525375094886', publicKey: 'k', botToken: 't' };
const GUILD = '900000000000000001';
const CHANNEL = '800000000000000001';
const MANAGE = String(1n << 5n);
const CAN_POST = String((1n << 10n) | (1n << 11n));
const NOON = Date.parse('2027-01-02T12:00:00Z');
const ITEMS = [
  { typeId: 34, name: 'Tritanium' },
  { typeId: 35, name: 'Pyerite' },
];
const SHARDS: Record<number, unknown> = {
  34: {
    types: {
      '34': {
        typeId: 34,
        dates: ['2026-09-01', '2026-12-01', '2026-12-31', '2027-01-01'],
        stations: { '60003760': { buy: [1, 1, 1, 1], sell: [100, 3, 4, 4.5] } },
      },
    },
  },
  35: { types: { '35': { typeId: 35, dates: ['2027-01-01'], stations: {} } } },
};

let sell: number | null = 5;
let clock = NOON;
let sent: { path: string; content: string; allowed_mentions: unknown }[] = [];
let failWith: DiscordApiError | null = null;
let broken: number | null = null;

const fetchImpl = (async (input: string | URL | Request) => {
  const url = new URL(String(input));
  if (url.hostname === 'market.fuzzwork.co.uk') {
    const types = url.searchParams.get('types')!.split(',');
    const row = { sell: { min: String(sell), orderCount: sell === null ? 0 : 1 } };
    return Response.json(Object.fromEntries(types.map((typeId) => [typeId, row])));
  }
  if (url.pathname === '/data/market/types.json') return Response.json(ITEMS);
  const shard = /shards\/(\d+)\.json$/.exec(url.pathname)?.[1];
  if (shard && Number(shard) === broken) return new Response('', { status: 500 });
  const body = shard ? SHARDS[Number(shard)] : undefined;
  return body ? Response.json(body) : new Response('', { status: 404 });
}) as typeof fetch;

const handlers = () =>
  channelAlertHandlers({ db, market: createPublicMarket(fetchImpl, () => clock) });

const tickDeps = (): DiscordFeedDeps => ({
  db,
  now: () => clock,
  apps: [APP],
  affiliations: async () => new Map(),
  log: () => undefined,
  fetchImpl,
  rest: async (_app, _method, path, body) => {
    if (failWith) throw failWith;
    sent.push({ path, ...(body as { content: string; allowed_mentions: unknown }) });
    return {};
  },
});

function interaction(
  sub: string,
  options: Record<string, string | number> = {},
  over: Partial<Interaction> & { permissions?: string; type?: number } = {}
): Interaction {
  const { permissions = MANAGE, ...rest } = over;
  const inner: InteractionOption[] = Object.entries(options).map(([name, value]) => ({
    name,
    value,
  }));
  return {
    type: InteractionType.Command,
    application_id: APP.id,
    guild_id: GUILD,
    channel_id: CHANNEL,
    app_permissions: CAN_POST,
    member: { permissions, user: { id: '7' } },
    data: { name: 'alert', options: [{ name: sub, options: inner }] },
    ...rest,
  };
}

const textOf = (response: InteractionResponse): string => {
  const embeds = response.data?.embeds as { description: string }[] | undefined;
  return embeds?.[0]?.description ?? String(response.data?.content);
};

async function run(
  sub: string,
  options: Record<string, string | number> = {},
  over: Parameters<typeof interaction>[2] = {}
): Promise<string> {
  let response = await handlers().command(interaction(sub, options, over), APP);
  if (response.followUp) response = await response.followUp();
  return textOf(response);
}

const choices = async (over: Parameters<typeof interaction>[2] = {}) => {
  const response = await handlers().autocomplete(
    interaction('remove', { alert: '' }, { type: InteractionType.Autocomplete, ...over }),
    APP
  );
  return response.data?.choices as { name: string; value: string }[];
};

const stored = async () =>
  (await db.collection(DISCORD_CHANNEL_ALERTS).doc(`${APP.id}_${GUILD}`).get()).data();

const priceAlert = (isk: number, when = 'below') => run('price', { item: 'Tritanium', when, isk });

const tick = async (price: number | null) => {
  sell = price;
  sent = [];
  await runChannelAlerts(tickDeps());
  return sent.map((post) => post.content);
};

emulatorSuite('Discord channel alerts', () => {
  beforeEach(async () => {
    await clearEmulator();
    sell = 5;
    clock = NOON;
    sent = [];
    failWith = null;
    broken = null;
  });
  afterAll(clearEmulator);

  describe('permissions', () => {
    it.each(['price', 'daily', 'list', 'remove'])(
      'refuses %s without Manage Server',
      async (sub) => {
        await priceAlert(4);
        const answer = await run(
          sub,
          { item: 'Pyerite', when: 'below', isk: 1, alert: (await choices())[0]!.value },
          { permissions: String(1n << 11n) }
        );
        expect(answer).toContain('Manage Server');
        expect((await stored())!.alerts).toHaveLength(1);
      }
    );

    it('lists no alerts to remove without Manage Server', async () => {
      await priceAlert(4);
      expect(await choices({ permissions: '0' })).toEqual([]);
    });

    it('lets an administrator create', async () => {
      expect(await run('daily', { item: 'Tritanium' }, { permissions: '8' })).toContain(
        'daily report'
      );
    });

    it('asks for the thread permission in a thread', async () => {
      expect(await run('daily', { item: 'Tritanium' }, { channel: { type: 11 } })).toContain(
        'View Channel and Send Messages'
      );
    });

    it('warns when the bot cannot post in the channel', async () => {
      expect(await run('daily', { item: 'Tritanium' }, { app_permissions: '0' })).toContain(
        'View Channel and Send Messages'
      );
    });
  });

  describe('cap and duplicates', () => {
    it(`holds at most ${MAX_ALERTS} per server`, async () => {
      for (let i = 1; i <= MAX_ALERTS; i++) await priceAlert(i);
      expect(await priceAlert(1000)).toContain(`already has ${MAX_ALERTS}`);
      expect(await run('daily', { item: 'Tritanium' })).toContain(`already has ${MAX_ALERTS}`);
      expect((await stored())!.alerts).toHaveLength(MAX_ALERTS);
    });

    it('keeps one copy of the same alert', async () => {
      await priceAlert(4);
      expect(await priceAlert(4)).toContain('already');
      expect((await stored())!.alerts).toHaveLength(1);
    });
  });

  it('lists and removes', async () => {
    await priceAlert(4);
    await run('daily', { item: 'Tritanium', hub: 'amarr' });
    const list = await run('list');
    expect(list).toContain(`<#${CHANNEL}> Tritanium (Jita): at or below 4 ISK`);
    expect(list).toContain('Tritanium (Amarr): daily report');
    const [first, second] = await choices();
    expect(first!.name).toMatch(/^1\. /);
    expect(second!.name).toMatch(/^2\. /);
    expect(list).toContain('2. <#');
    expect(first!.name).toContain('this channel');
    await run('remove', { alert: first!.value });
    await run('remove', { alert: second!.value });
    expect(await stored()).toBeUndefined();
    expect(await run('list')).toContain('no alerts');
  });

  describe('price alert edges', () => {
    it('posts once per crossing, with no mentions', async () => {
      await priceAlert(4);
      expect(await tick(5)).toEqual([]);
      expect(await tick(4)).toEqual(['**Tritanium** is 4 ISK at Jita, at or below 4 ISK.']);
      expect(sent[0]).toMatchObject({
        path: `/channels/${CHANNEL}/messages`,
        allowed_mentions: { parse: [] },
      });
      expect(await tick(3)).toEqual([]);
      expect(await tick(5)).toEqual([]);
      expect(await tick(3.5)).toHaveLength(1);
    });

    it('posts at the first check when already past the target', async () => {
      await priceAlert(4, 'above');
      expect(await tick(5)).toEqual(['**Tritanium** is 5 ISK at Jita, at or above 4 ISK.']);
    });

    it('keeps its state when there is no price', async () => {
      await priceAlert(4);
      await tick(3);
      expect(await tick(null)).toEqual([]);
      expect(await tick(3)).toEqual([]);
    });

    it('tries again after a failed send, not after a missing channel', async () => {
      await priceAlert(4);
      failWith = new DiscordApiError(500, undefined, 'down');
      await tick(3);
      failWith = null;
      expect(await tick(3)).toHaveLength(1);
      await tick(5);
      failWith = new DiscordApiError(403, 50013, 'denied');
      await tick(3);
      failWith = null;
      expect(await tick(3)).toEqual([]);
    });
  });

  describe('daily report', () => {
    it('posts one line per watched item, once a day after noon UTC', async () => {
      await run('daily', { item: 'Tritanium' });
      await run('daily', { item: 'Pyerite' });
      clock = NOON - 60_000;
      expect(await tick(5)).toEqual([]);
      clock = NOON;
      expect(await tick(5)).toEqual([
        [
          '**Daily market report** · snapshot of 2027-01-01',
          '**Tritanium** (Jita): 4.5 ISK, day +12.5%, 100% of 90 day range',
          '**Pyerite** (Jita): no price in the latest daily snapshot',
        ].join('\n'),
      ]);
      expect(await tick(5)).toEqual([]);
      clock = NOON + 86_400_000;
      expect(await tick(5)).toHaveLength(1);
    });

    it('prints no price for an item it cannot read, and waits when it can read none', async () => {
      await run('daily', { item: 'Tritanium' });
      broken = 34;
      expect(await tick(5)).toEqual([]);
      await run('daily', { item: 'Pyerite' });
      expect(await tick(5)).toEqual([expect.stringContaining('Tritanium** (Jita): no price')]);
    });

    it('stops when its time is up', async () => {
      await priceAlert(4);
      await run('price', { item: 'Tritanium', when: 'below', isk: 4 }, { guild_id: '2' });
      sell = 3;
      const deps = tickDeps();
      const result = await runChannelAlerts({
        ...deps,
        rest: async (...args) => {
          clock += RUN_BUDGET_MS;
          return deps.rest(...args);
        },
      });
      expect(result).toMatchObject({ alerts: 1, skipped: 1 });
    });

    it('tries again after a failed send', async () => {
      await run('daily', { item: 'Tritanium' });
      failWith = new DiscordApiError(500, undefined, 'down');
      await tick(5);
      failWith = null;
      expect(await tick(5)).toHaveLength(1);
    });
  });
});
