import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { db } from '@/db';
import { configureEsi, ESI_BASE_URL } from '@/esi/client';
import { forgetStructureRefusals, loadStructureBook } from './structureBooks';
import { loadStructureOrders } from './useStructureOrders';

const CHARACTER = 42;
const OPEN = 1_035_000_000_001;
const CLOSED = 1_035_000_000_002;
const BROKEN = 1_035_000_000_003;

const order = (order_id: number, extra = {}) => ({
  duration: 90,
  is_buy_order: false,
  issued: '2026-09-01T00:00:00Z',
  location_id: OPEN,
  min_volume: 1,
  order_id,
  price: 950,
  range: 'region',
  type_id: 34,
  volume_remain: 10,
  volume_total: 10,
  ...extra,
});

const server = setupServer();
let closedCalls = 0;

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterAll(() => server.close());

beforeEach(async () => {
  closedCalls = 0;
  configureEsi({ getToken: vi.fn(async () => 'tok') });
  await db.esiCache.clear();
  server.use(
    http.get(`${ESI_BASE_URL}/markets/structures/${OPEN}`, () =>
      HttpResponse.json([order(1), order(2, { is_buy_order: true }), order(3, { type_id: 35 })], {
        headers: { 'X-Pages': '1' },
      })
    ),
    http.get(`${ESI_BASE_URL}/markets/structures/${CLOSED}`, () => {
      closedCalls += 1;
      return HttpResponse.json({ error: 'Forbidden' }, { status: 403 });
    }),
    http.get(`${ESI_BASE_URL}/markets/structures/${BROKEN}`, () => HttpResponse.error())
  );
});
afterEach(() => {
  server.resetHandlers();
  configureEsi({ getToken: null });
});

describe('loadStructureBook', () => {
  it('asks a structure that refused only once, until the refusal is forgotten', async () => {
    expect(await loadStructureBook(CHARACTER, CLOSED)).toEqual({ status: 'refused' });
    expect(await loadStructureBook(CHARACTER, CLOSED)).toEqual({ status: 'refused' });
    expect(closedCalls).toBe(1);

    await forgetStructureRefusals(CHARACTER, [CLOSED]);
    await loadStructureBook(CHARACTER, CLOSED);
    expect(closedCalls).toBe(2);
  });

  it('remembers a refusal for the Character that got it', async () => {
    await loadStructureBook(CHARACTER, CLOSED);
    await loadStructureBook(CHARACTER + 1, CLOSED);
    expect(closedCalls).toBe(2);
  });
});

describe('loadStructureOrders', () => {
  const candidate = (id: number) => ({ id, name: `S${id}`, systemId: 30002537, added: false });

  it('returns only the item, placed in the structure system, and says what each structure did', async () => {
    const { checked, found } = await loadStructureOrders(
      CHARACTER,
      34,
      [OPEN, CLOSED, BROKEN].map(candidate)
    );
    expect(found.orders.map((o) => [o.order_id, o.system_id])).toEqual([
      [1, 30002537],
      [2, 30002537],
    ]);
    expect(found.fetchedAt).not.toBeNull();
    expect(checked.map(({ id, result, sellCount }) => [id, result, sellCount])).toEqual([
      [OPEN, 'ok', 1],
      [CLOSED, 'refused', 0],
      [BROKEN, 'failed', 0],
    ]);
  });
});
