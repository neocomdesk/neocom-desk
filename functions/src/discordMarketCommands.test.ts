import { afterEach, describe, expect, it, vi } from 'vitest';
import { DISCORD_COMMANDS } from './discordCommands.js';
import { InteractionType, type Interaction } from './discordInteractions.js';
import { createPublicMarket, marketHandlers } from './discordMarketCommands.js';

const APP = { id: '1', publicKey: 'k', botToken: 't' };
const NOW = Date.parse('2027-01-01T12:00:00Z');
const ITEMS = [
  { typeId: 34, name: 'Tritanium' },
  { typeId: 17715, name: 'Gila' },
  { typeId: 17716, name: 'Gila Blueprint' },
  { typeId: 99, name: 'Compressed Gila Bits' },
];
const DATES = ['2026-12-01', '2026-12-24', '2026-12-31'];
const SHARD = {
  types: {
    '34': {
      typeId: 34,
      dates: DATES,
      stations: { '60003760': { buy: [2, 4, 3.95], sell: [5, 4, 4.12] } },
    },
  },
};
const offer = (over: Record<string, unknown>) => ({
  contractId: 1,
  regionId: 10000002,
  locationId: 60003760,
  typeId: 17715,
  price: 200_000_000,
  isAuction: false,
  quantity: 1,
  lineCount: 1,
  dateExpired: NOW + 1_000_000,
  ...over,
});
const INDEX = {
  lastSyncedAt: NOW - 3_600_000,
  types: { '17715': { count: 9, cheapest: 1, objects: ['contract-offers/bundles/a.json'] } },
};

function fakeFetch(rows: unknown[] = []) {
  const names = [
    { id: 60003760, name: 'Jita IV - Moon 4' },
    { id: 10000002, name: 'The Forge' },
    { id: 17715, name: 'Gila' },
  ];
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    const body = url.endsWith('/data/market/types.json')
      ? ITEMS
      : url.endsWith('/open-prices/shards/34.json')
        ? SHARD
        : url.endsWith('/contract-offers/index.json')
          ? INDEX
          : url.endsWith('/contract-offers/bundles/a.json')
            ? rows
            : url.endsWith('/universe/names/')
              ? names
              : null;
    return body === null
      ? new Response('', { status: 404 })
      : new Response(JSON.stringify(body), { status: 200 });
  });
}

const handlersWith = (fetchImpl: typeof fetch) =>
  marketHandlers(createPublicMarket(fetchImpl, () => NOW));

const command = (name: string, options: Record<string, string>): Interaction => ({
  type: InteractionType.Command,
  application_id: '1',
  data: { name, options: Object.entries(options).map(([n, value]) => ({ name: n, value })) },
});

async function run(name: string, options: Record<string, string>, rows: unknown[] = []) {
  const handler = handlersWith(fakeFetch(rows)).commands[name]!;
  const deferred = await handler(command(name, options), APP);
  const done = await deferred.followUp!();
  return String(done.data?.content);
}

const typing = (value: string): Interaction => ({
  type: InteractionType.Autocomplete,
  application_id: '1',
  data: { name: 'price', options: [{ name: 'item', value, focused: true }] },
});

afterEach(() => vi.useRealTimers());

describe('/price', () => {
  it('gives the Jita price with its 7 and 30 day change by default', async () => {
    const content = await run('price', { item: 'tritanium' });
    expect(content).toContain('**Tritanium** · Jita');
    expect(content).toContain('Sell 4.12 ISK (7d +3.0%, 30d -17.6%)');
    expect(content).toContain('Buy 3.95 ISK (7d -1.2%, 30d +97.5%)');
    expect(content).toContain('2026-12-31');
  });

  it('says when a hub has no orders for the item', async () => {
    const content = await run('price', { item: 'Tritanium', hub: 'amarr' });
    expect(content).toContain('No price');
    expect(content).toContain('Amarr');
  });

  it('answers an unknown item', async () => {
    expect(await run('price', { item: 'Tritanum @everyone' })).toBe(
      'No item named "Tritanum everyone". Pick one from the list as you type.'
    );
  });
});

describe('/contracts', () => {
  it('gives the cheapest plain offer per unit, not a bundle, trade or bare auction', async () => {
    const content = await run('contracts', { item: 'Gila' }, [
      offer({ contractId: 2, price: 1, lineCount: 3 }),
      offer({ contractId: 3, price: 1, requestsItems: true }),
      offer({ contractId: 4, price: 1, requestedPlex: 5 }),
      offer({ contractId: 5, price: 1, isAuction: true }),
      offer({ contractId: 6, price: 1, dateExpired: NOW - 1 }),
      offer({ contractId: 7, price: 300_000_000, quantity: 2 }),
      offer({ contractId: 8 }),
    ]);
    expect(content).toContain('**Gila** · public contracts');
    expect(content).toContain('Cheapest: 300,000,000 ISK for 2 · Jita IV - Moon 4');
    expect(content).toContain('6 contracts');
  });

  it('adds up several stacks of the one item, and quotes an auction by its buyout', async () => {
    const stacks = await run('contracts', { item: 'Gila' }, [
      offer({ lineCount: 2 }),
      offer({ lineCount: 2, quantity: 3 }),
    ]);
    expect(stacks).toContain('Cheapest: 200,000,000 ISK for 4 ·');
    const auction = await run('contracts', { item: 'Gila' }, [
      offer({ isAuction: true, price: 1, buyout: 5_000_000, isBlueprintCopy: true, runs: 10 }),
    ]);
    expect(auction).toContain('Cheapest: 5,000,000 ISK (copy, 10 runs)');
  });

  it('never names a player structure', async () => {
    const content = await run('contracts', { item: 'Gila' }, [
      offer({ locationId: 1_035_466_617_946 }),
    ]);
    expect(content).toContain('a player structure in The Forge');
  });

  it('says when nothing sells it alone, and when no contract holds it', async () => {
    expect(await run('contracts', { item: 'Gila' }, [offer({ lineCount: 2 })])).toContain(
      'none sells it alone'
    );
    expect(await run('contracts', { item: 'Tritanium' })).toContain('No public contracts');
  });
});

describe('item autocomplete', () => {
  it('lists the exact name first, then prefixes, then other matches', async () => {
    const res = await handlersWith(fakeFetch()).autocomplete.price!(typing('gila'), APP);
    expect(res).toEqual({
      type: 8,
      data: {
        choices: ['Gila', 'Gila Blueprint', 'Compressed Gila Bits'].map((name) => ({
          name,
          value: name,
        })),
      },
    });
  });

  it('offers items on contract that are not on the market', async () => {
    const fetchImpl = fakeFetch();
    const marketOnly = ITEMS.filter((item) => item.typeId !== 17715);
    fetchImpl.mockImplementationOnce(async () => new Response(JSON.stringify(marketOnly)));
    const res = await handlersWith(fetchImpl).autocomplete.contracts!(typing('gila'), APP);
    expect(res.data?.choices).toContainEqual({ name: 'Gila', value: 'Gila' });
  });

  it('keeps the old list when a later refresh fails', async () => {
    const fetchImpl = fakeFetch();
    let time = NOW;
    const handler = marketHandlers(createPublicMarket(fetchImpl, () => time)).autocomplete.price!;
    await handler(typing('gila'), APP);
    time += 24 * 3_600_000;
    fetchImpl.mockResolvedValue(new Response('', { status: 500 }));
    for (let i = 0; i < 2; i += 1) {
      const res = await handler(typing('gila'), APP);
      expect((res.data?.choices as unknown[]).length).toBe(3);
    }
  });

  it('answers with no choices while a cold list is still loading', async () => {
    vi.useFakeTimers();
    const never = vi.fn(() => new Promise<Response>(() => undefined));
    const pending = handlersWith(never).autocomplete.price!(typing('gi'), APP);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await pending).toEqual({ type: 8, data: { choices: [] } });
  });

  it('answers with no choices when the list fails, and loads it next time', async () => {
    const fetchImpl = fakeFetch();
    fetchImpl.mockResolvedValueOnce(new Response('', { status: 500 }));
    const handler = handlersWith(fetchImpl).autocomplete.price!;
    expect(await handler(typing('gila'), APP)).toMatchObject({ data: { choices: [] } });
    const second = await handler(typing('gila'), APP);
    expect((second.data?.choices as unknown[]).length).toBe(3);
  });
});

describe('registration', () => {
  it('registers both commands for everyone with an autocompleted item', () => {
    for (const name of ['price', 'contracts']) {
      const registered = DISCORD_COMMANDS.find((c) => c.name === name);
      expect(registered).toMatchObject({
        options: expect.arrayContaining([
          expect.objectContaining({ name: 'item', required: true, autocomplete: true }),
        ]),
      });
      expect(registered).not.toHaveProperty('default_member_permissions');
    }
  });
});
