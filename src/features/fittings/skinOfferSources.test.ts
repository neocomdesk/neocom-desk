import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PublicContractOfferRow } from '@/engine/contracts/contractOffers';
import type { LpSnapshotStore } from '@/features/loyalty/lpStoreSnapshot';
import { getTradeHub } from '@/market/hubs';
import { loadSkinOffers } from './skinOfferSources';

const HULL = 587;
const SET = 31;
const LICENCE = 100;
const TOKEN = 48121;
const DED = 1000137;
const jita = getTradeHub('jita')!;

const sells = new Map<string, number>();
const downHubs = new Set<string>();
let snapshotOnly = false;
const asked: string[] = [];
let contracts: PublicContractOfferRow[] | null = [];
let indexed = true;
let stores: LpSnapshotStore[] | null = [];
let lpRate: number | null = null;
const loadLpRates = vi.fn(() => Promise.resolve(() => ({ rate: lpRate, source: null })));

vi.mock('@/sde/loadSde', () => ({
  loadSkinLicences: () => Promise.resolve({ [HULL]: { [SET]: [[LICENCE]] } }),
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadLpCorporations: () => Promise.resolve([{ id: DED, name: 'DED' }]),
}));
vi.mock('@/market/prices', () => ({
  getHubPricesWithStatus: (
    hub: { id: string },
    typeIds: number[],
    _now: unknown,
    { allowStale = true } = {}
  ) => {
    asked.push(`${hub.id}:${typeIds.join()}`);
    return Promise.resolve({
      prices: new Map(
        typeIds.map((id) => [id, { sellMin: sells.get(`${hub.id}:${id}`) ?? null }] as const)
      ),
      unreachable: downHubs.has(hub.id) || (snapshotOnly && !allowStale),
    });
  },
}));
vi.mock('@/features/contractSearch/publicContractOfferIndex', () => ({
  loadOfferIndex: () => Promise.resolve(indexed ? {} : null),
  loadOffersForTypes: () => Promise.resolve(contracts),
}));
vi.mock('@/features/loyalty/lpStoreSnapshot', async (importActual) => ({
  ...(await importActual<typeof import('@/features/loyalty/lpStoreSnapshot')>()),
  loadLpStoreSnapshot: () => Promise.resolve({ cached: stores && { data: { rows: stores } } }),
}));
vi.mock('@/features/loyalty/lpRates', () => ({ loadLpRates: () => loadLpRates() }));

const contract = (price: number): PublicContractOfferRow => ({
  contractId: 1,
  regionId: 1,
  locationId: 1,
  typeId: LICENCE,
  price,
  isAuction: false,
  quantity: 1,
  lineCount: 1,
  dateExpired: Date.now() + 60_000,
});
const store = (required: [number, number][] = []): LpSnapshotStore => ({
  corporationId: DED,
  systemIds: [],
  offers: [
    [5, LICENCE, 1, 10, 1000, required],
    [6, 999, 1, 10, 1000, []],
  ],
});
const read = () => loadSkinOffers(HULL, SET, jita);

beforeEach(() => {
  sells.clear();
  downHubs.clear();
  snapshotOnly = false;
  asked.length = 0;
  contracts = [];
  indexed = true;
  stores = [];
  lpRate = null;
  loadLpRates.mockClear();
});

describe('loadSkinOffers', () => {
  it('is empty, and complete, when nobody sells the SKIN', async () => {
    expect(await read()).toEqual({ offers: [], incomplete: false });
  });

  it('asks for nothing when the SKIN has no licence', async () => {
    expect(await loadSkinOffers(HULL, 77, jita)).toEqual({ offers: [], incomplete: false });
    expect(asked).toEqual([]);
  });

  it('prices the pilot’s hub, and the others only when it has none', async () => {
    sells.set(`jita:${LICENCE}`, 50).set(`amarr:${LICENCE}`, 40);
    expect((await read()).offers).toEqual([
      { kind: 'market', hubId: 'jita', typeId: LICENCE, isk: 50 },
    ]);
    expect(asked).toEqual([`jita:${LICENCE}`]);

    sells.delete(`jita:${LICENCE}`);
    sells.set(`hek:${LICENCE}`, 45);
    expect((await read()).offers).toEqual([
      { kind: 'market', hubId: 'amarr', typeId: LICENCE, isk: 40 },
    ]);
    expect(asked.slice(1)).toEqual(
      ['jita', 'amarr', 'dodixie', 'rens', 'hek'].map((id) => `${id}:${LICENCE}`)
    );
  });

  it('does not take a stored hub price for an answer of today', async () => {
    snapshotOnly = true;
    expect(await read()).toEqual({ offers: [], incomplete: true });
  });

  it('ranks a contract against the market', async () => {
    sells.set(`jita:${LICENCE}`, 50);
    contracts = [contract(45)];
    expect((await read()).offers.map(({ kind }) => kind)).toEqual(['contract', 'market']);
  });

  it('values LP at the app’s rate, turn-in items included', async () => {
    sells.set(`jita:${LICENCE}`, 5000).set(`jita:${TOKEN}`, 3);
    stores = [store([[TOKEN, 10]])];
    lpRate = 2;
    const { offers } = await read();
    expect(offers.map(({ kind }) => kind)).toEqual(['lp', 'market']);
    expect(offers[0]).toMatchObject({
      corpName: 'DED',
      offerId: 5,
      lp: 1000,
      isk: 10,
      turnIns: true,
      cost: 2040,
    });
  });

  it('lists LP last when its rate or a turn-in item has no price', async () => {
    sells.set(`jita:${LICENCE}`, 5000);
    stores = [store()];
    expect((await read()).offers.map(({ kind }) => kind)).toEqual(['market', 'lp']);
    stores = [store([[TOKEN, 10]])];
    lpRate = 2;
    expect((await read()).offers.map(({ kind }) => kind)).toEqual(['market', 'lp']);
  });

  it('does not value LP when there is nothing to compare it with', async () => {
    stores = [store()];
    expect((await read()).offers).toMatchObject([{ kind: 'lp', cost: null }]);
    expect(loadLpRates).not.toHaveBeenCalled();
  });

  it('keeps an LP offer it could not value', async () => {
    sells.set(`jita:${LICENCE}`, 5000);
    stores = [store()];
    loadLpRates.mockRejectedValueOnce(new Error('down'));
    expect(await read()).toMatchObject({
      offers: [{ kind: 'market' }, { kind: 'lp', cost: null }],
      incomplete: false,
    });
  });

  it('says when a source could not be read, and keeps the others', async () => {
    contracts = [contract(45)];
    downHubs.add('jita');
    expect(await read()).toMatchObject({ offers: [{ kind: 'contract' }], incomplete: true });
    downHubs.clear();
    stores = null;
    expect(await read()).toMatchObject({ offers: [{ kind: 'contract' }], incomplete: true });
    stores = [];
    contracts = null;
    expect(await read()).toEqual({ offers: [], incomplete: true });
    indexed = false;
    expect(await read()).toEqual({ offers: [], incomplete: true });
  });
});
