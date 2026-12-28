import { describe, expect, it } from 'vitest';
import { buildAppraisal, type AppraisalItem } from './appraisal';
import {
  appraisalRowTurnIn,
  appraisalSellGroups,
  daysToClear,
  type AppraisalSellPlanOptions,
  type AppraisalTurnInLookup,
} from './appraisalSellGroups';
import { tradesOnFewDays, type ItemSales } from './haulingMarket';
import { ZERO_STANDINGS } from './standings';
import type { TurnInOffer } from './turnIn';

function item(overrides: Partial<AppraisalItem> & { typeId: number }): AppraisalItem {
  return { name: `Item ${overrides.typeId}`, quantity: 10, buy: 100, sell: 200, ...overrides };
}

const FEES = { accountingLevel: 0, brokerRelationsLevel: 0, standing: ZERO_STANDINGS };

function plan(items: AppraisalItem[], options: Partial<AppraisalSellPlanOptions> = {}) {
  return appraisalSellGroups(buildAppraisal(items, 100), {
    fees: FEES,
    pricePercent: 100,
    ...options,
  });
}

function groups(items: AppraisalItem[], turnIn?: AppraisalTurnInLookup) {
  const g = plan(items, { turnIn });
  return {
    sellNow: g.sellNow.map((i) => i.typeId),
    list: g.list.map((i) => i.typeId),
    refine: g.refine.map((i) => i.typeId),
    turnIn: g.turnIn.map((i) => i.typeId),
  };
}

function sold(perDay: number, overrides: Partial<ItemSales> = {}): ItemSales {
  return { perDay, daysWithTrades: 30, days: 30, ...overrides };
}

function ids(items: readonly AppraisalItem[]) {
  return items.map((i) => i.typeId);
}

function bulk(overrides: Partial<AppraisalItem> & { typeId: number }): AppraisalItem {
  return item({ quantity: 1000, ...overrides });
}

function offer(overrides: Partial<TurnInOffer> = {}): TurnInOffer {
  return {
    objectiveId: 'obj-1',
    campaignId: 'camp-1',
    typeId: 1,
    iskPerItem: 60,
    iskPerInterval: 60,
    iskInterval: 1,
    lpPerItem: 0,
    lpPerBlock: 0,
    lpBlockSize: null,
    lpCorporationId: null,
    lpValue: null,
    lpIskPerItem: null,
    totalPerItem: 60,
    traderTypeId: 900,
    traderName: 'Secure Strength Trader',
    systemId: 30045324,
    progress: 0,
    targetProgress: 1_000_000,
    filled: 0,
    remaining: 1_000_000,
    maxPerParticipant: null,
    ...overrides,
  };
}

function lookup(
  offers: TurnInOffer[],
  contributed?: Record<string, number>
): AppraisalTurnInLookup {
  return {
    offerFor: (typeId) => offers.find((o) => o.typeId === typeId) ?? null,
    contributedTo: contributed ? (objectiveId) => contributed[objectiveId] ?? null : undefined,
  };
}

describe('appraisalSellGroups', () => {
  it('turns in an item whose Turn-in Reward beats selling it now', () => {
    expect(groups([item({ typeId: 1, buy: 50, sell: 55 })], lookup([offer()]))).toEqual({
      sellNow: [],
      list: [],
      refine: [],
      turnIn: [1],
    });
  });

  it('sells an item whose Turn-in Reward does not beat Sell now', () => {
    const g = groups([item({ typeId: 1, buy: 60, sell: 100 })], lookup([offer()]));
    expect(g.turnIn).toEqual([]);
    expect(g.list).toEqual([1]);
  });

  it('turns in an item nobody is buying, and leaves items without an offer alone', () => {
    const g = groups(
      [item({ typeId: 1, buy: null, sell: null }), item({ typeId: 2 })],
      lookup([offer()])
    );
    expect(g).toEqual({ sellNow: [], list: [2], refine: [], turnIn: [1] });
  });

  it('puts an item in no turn-in group without turn-in data', () => {
    expect(groups([item({ typeId: 1, buy: 50 })]).turnIn).toEqual([]);
  });

  it('keeps a refine win over a smaller Turn-in Reward, and turns in over a smaller refine', () => {
    const refinable = item({
      typeId: 1,
      buy: 10,
      refine: { valueAtFullPrice: 5000, pricedAll: true, unitsLeftOver: 0 },
    });
    expect(groups([refinable], lookup([offer()])).refine).toEqual([1]);
    expect(groups([refinable], lookup([offer({ iskPerInterval: 600 })])).turnIn).toEqual([1]);
  });

  it('lists every item in exactly one group', () => {
    const g = groups(
      [
        item({ typeId: 1, buy: 50, sell: 55 }),
        item({ typeId: 2 }),
        item({ typeId: 3, sell: null }),
      ],
      lookup([offer()])
    );
    expect(g).toEqual({ sellNow: [3], list: [2], refine: [], turnIn: [1] });
  });

  it('lists an item whose undercut price beats the best buy order', () => {
    expect(groups([item({ typeId: 1 })])).toEqual({
      sellNow: [],
      list: [1],
      refine: [],
      turnIn: [],
    });
  });

  it('sells now when the undercut price is no better than the best buy order', () => {
    expect(groups([item({ typeId: 1, buy: 150, sell: 101 })])).toEqual({
      sellNow: [1],
      list: [],
      refine: [],
      turnIn: [],
    });
  });

  it('sells now when nobody is selling, so there is nothing to undercut', () => {
    expect(groups([item({ typeId: 1, sell: null })]).sellNow).toEqual([1]);
  });

  it('leaves out an item with neither a buy order nor a legal undercut', () => {
    expect(groups([item({ typeId: 1, buy: null, sell: null })])).toEqual({
      sellNow: [],
      list: [],
      refine: [],
      turnIn: [],
    });
  });

  it('lists an item nobody is buying, since listing needs no buyer', () => {
    expect(groups([item({ typeId: 1, buy: null })]).list).toEqual([1]);
  });

  it('refines an item when refining beats selling it as is, and not twice', () => {
    const refinable = item({
      typeId: 1,
      refine: { valueAtFullPrice: 5000, pricedAll: true, unitsLeftOver: 0 },
    });
    expect(groups([refinable])).toEqual({ sellNow: [], list: [], refine: [1], turnIn: [] });
  });

  it('sells a refinable item that refining does not beat', () => {
    const notWorth = item({
      typeId: 1,
      refine: { valueAtFullPrice: 10, pricedAll: true, unitsLeftOver: 0 },
    });
    expect(groups([notWorth]).list).toEqual([1]);
  });

  it('keeps each group in the pasted order and puts every item in at most one', () => {
    const g = groups([item({ typeId: 3 }), item({ typeId: 2, sell: null }), item({ typeId: 1 })]);
    expect(g).toEqual({ sellNow: [2], list: [3, 1], refine: [], turnIn: [] });
  });
});

describe('appraisalSellGroups after fees', () => {
  it('lists an item that pays more listed than refined, even when refining beats selling now', () => {
    const g = plan([
      bulk({
        typeId: 1,
        buy: 100,
        sell: 400,
        refine: { valueAtFullPrice: 150_000, pricedAll: true, unitsLeftOver: 0 },
      }),
    ]);
    expect(ids(g.list)).toEqual([1]);
    expect(g.refine).toEqual([]);
  });

  it('sells now when the undercut beats the buy order but loses once tax and broker fee are paid', () => {
    const g = plan([bulk({ typeId: 1, buy: 100, sell: 102 })]);
    expect(ids(g.sellNow)).toEqual([1]);
    expect(g.list).toEqual([]);
  });

  it('sells now when listing gains less ISK than the minimum', () => {
    const items = [bulk({ typeId: 1, buy: 100, sell: 120 })];
    expect(ids(plan(items, { minGain: { unit: 'isk', value: 20_000 } }).sellNow)).toEqual([1]);
    expect(ids(plan(items, { minGain: { unit: 'isk', value: 1_000 } }).list)).toEqual([1]);
  });

  it('sells now when listing gains less than the minimum percent over selling now', () => {
    const items = [bulk({ typeId: 1, buy: 100, sell: 120 })];
    expect(ids(plan(items, { minGain: { unit: 'pct', value: 20 } }).sellNow)).toEqual([1]);
    expect(ids(plan(items, { minGain: { unit: 'pct', value: 5 } }).list)).toEqual([1]);
  });

  it('fills the free order slots with the biggest gains and makes the rest wait', () => {
    const g = plan(
      [
        bulk({ typeId: 1, buy: 100, sell: 150 }),
        bulk({ typeId: 2, buy: 100, sell: 300 }),
        bulk({ typeId: 3, buy: 100, sell: 200 }),
      ],
      { freeSlots: 2 }
    );
    expect(ids(g.list)).toEqual([2, 3]);
    expect(ids(g.wait)).toEqual([1]);
    expect(g.sellNow).toEqual([]);
  });

  it('sells the overflow now on Clear out, refining what refines for more', () => {
    const g = plan(
      [
        bulk({ typeId: 1, buy: 100, sell: 300 }),
        bulk({ typeId: 2, buy: 100, sell: 200 }),
        bulk({
          typeId: 3,
          buy: 100,
          sell: 250,
          refine: { valueAtFullPrice: 150_000, pricedAll: true, unitsLeftOver: 0 },
        }),
      ],
      { freeSlots: 1, clearOut: true }
    );
    expect(ids(g.list)).toEqual([1]);
    expect(ids(g.sellNow)).toEqual([2]);
    expect(ids(g.refine)).toEqual([3]);
    expect(g.wait).toEqual([]);
    expect(ids([...g.cleared])).toEqual([2, 3]);
  });

  it('keeps an overflow item nobody buys waiting, even on Clear out', () => {
    const g = plan(
      [bulk({ typeId: 1, buy: 100, sell: 300 }), bulk({ typeId: 2, buy: null, sell: 200 })],
      { freeSlots: 1, clearOut: true }
    );
    expect(ids(g.list)).toEqual([2]);
    expect(
      ids(plan([bulk({ typeId: 2, buy: null })], { freeSlots: 0, clearOut: true }).wait)
    ).toEqual([2]);
  });

  it('gives slow sellers a slot only after every fast seller, and names them', () => {
    const items = [
      bulk({ typeId: 1, buy: 100, sell: 300 }),
      bulk({ typeId: 2, buy: 100, sell: 150 }),
    ];
    const sales = (typeId: number) => sold(typeId === 1 ? 10 : 10_000);
    const tight = plan(items, { freeSlots: 1, sales });
    expect(ids(tight.list)).toEqual([2]);
    expect(ids(tight.wait)).toEqual([1]);
    expect([...tight.slow]).toEqual([[items[0], 'volume']]);
    expect(ids(plan(items, { freeSlots: 2, sales }).list)).toEqual([1, 2]);
  });

  it('counts an item with no sales in the region as slow, and none when sales are unknown', () => {
    const items = [bulk({ typeId: 1, buy: 100, sell: 300 })];
    expect(
      ids([...plan(items, { sales: () => sold(0, { daysWithTrades: 0 }) }).slow.keys()])
    ).toEqual([1]);
    expect([...plan(items, { sales: () => null }).slow.keys()]).toEqual([]);
  });

  it('counts an item that trades on few days as slow, even when one sale would clear it', () => {
    const pants = item({ typeId: 1, quantity: 1, buy: 9_260_000, sell: 50_000_000 });
    const g = plan([pants], { sales: () => sold(8 / 30, { daysWithTrades: 6 }) });
    expect([...g.slow.values()]).toEqual(['fewDays']);
    expect([...plan([pants], { sales: () => sold(8 / 30) }).slow]).toEqual([]);
  });

  it('judges few trading days against the days the sales cover', () => {
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 7 }))).toBe(true);
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 8 }))).toBe(false);
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 2, days: 5 }))).toBe(false);
    expect(tradesOnFewDays(sold(1, { daysWithTrades: 1, days: 5 }))).toBe(true);
  });

  it('prices each item on its chosen route and its gain over the next best', () => {
    const listed = bulk({ typeId: 1, buy: 100, sell: 200 });
    const g = plan([listed]);
    expect(g.figures.get(listed)?.net).toBeCloseTo(178_910.5, 1);
    expect(g.figures.get(listed)?.gain).toBeCloseTo(178_910.5 - 92_500, 1);
  });

  it('keeps what a sell order would add on an item that sells now, so the plan can say why', () => {
    const loses = bulk({ typeId: 1, buy: 100, sell: 102 });
    const small = bulk({ typeId: 2, buy: 100, sell: 120 });
    const unlisted = bulk({ typeId: 3, sell: null });
    const g = plan([loses, small, unlisted], { minGain: { unit: 'isk', value: 20_000 } });
    expect(ids(g.sellNow)).toEqual([1, 2, 3]);
    expect(g.figures.get(loses)).toMatchObject({ reason: 'listLess' });
    expect(g.figures.get(loses)?.gain).toBeLessThan(0);
    expect(g.figures.get(small)).toMatchObject({ reason: 'belowMin' });
    expect(g.figures.get(small)?.gain).toBeGreaterThan(0);
    expect(g.figures.get(unlisted)).toMatchObject({ gain: null, reason: 'noSellOrders' });
    const atBuy = bulk({ typeId: 5, buy: 200, sell: 200 });
    expect(plan([atBuy]).figures.get(atBuy)).toMatchObject({ reason: 'noRoomAboveBuy' });
    const cleared = plan([bulk({ typeId: 4, sell: 300 }), small], { freeSlots: 1, clearOut: true });
    expect(cleared.figures.get(small)).toMatchObject({ reason: 'noSlot' });
    expect(cleared.figures.get(small)?.gain).toBeGreaterThan(0);
  });
});

describe('appraisalSellGroups against every route', () => {
  it('lists rather than turns in when the sell order pays more than the Turn-in Reward', () => {
    const g = plan([bulk({ typeId: 1, buy: 50, sell: 400 })], {
      turnIn: lookup([offer({ iskPerInterval: 60 })]),
    });
    expect(ids(g.list)).toEqual([1]);
    expect(g.turnIn).toEqual([]);
  });

  it('never lists at or below the best buy order, even when buy orders take only part', () => {
    const g = plan([
      bulk({
        typeId: 1,
        buy: 100,
        sell: 100.01,
        buyWalk: { topBid: 100, topBidTakes: 10, filled: 10, unsold: 990, movedPrice: false },
      }),
    ]);
    expect(g.list).toEqual([]);
    expect(ids(g.sellNow)).toEqual([1]);
  });

  it('takes the broker fee and sales tax off minerals it lists', () => {
    const refinable = bulk({
      typeId: 1,
      buy: 100,
      sell: 101,
      refine: {
        valueAtFullPrice: 90_000,
        pricedAll: true,
        unitsLeftOver: 0,
        sellValueAtFullPrice: 120_000,
        sellPricedAll: true,
      },
    });
    expect(plan([refinable]).figures.get(refinable)?.net).toBeCloseTo(
      120_000 * (1 - 0.075 - 0.03),
      0
    );
  });
});

const ISOGEN = 37;
const MEXALLON = 36;

function oreStack(
  typeId: number,
  minerals: readonly number[],
  values: { buy: number; sell: number },
  overrides: Partial<AppraisalItem> = {}
): AppraisalItem {
  return bulk({
    typeId,
    buy: 100,
    sell: 200,
    refine: {
      valueAtFullPrice: values.buy,
      pricedAll: true,
      unitsLeftOver: 0,
      sellValueAtFullPrice: values.sell,
      sellPricedAll: true,
      detail: {
        portionSize: 100,
        materials: minerals.map((mineral) => ({ typeId: mineral, quantity: 100 })),
        efficiency: 1,
        materialPrices: Object.fromEntries(minerals.map((mineral) => [mineral, 200])),
        materialSellPrices: Object.fromEntries(minerals.map((mineral) => [mineral, 300])),
      },
    },
    ...overrides,
  });
}

function blueprintNeeding(
  typeId: number,
  quantity: number
): AppraisalSellPlanOptions['blueprints'] {
  return () => ({
    product: {
      typeId: 900,
      name: 'Product',
      quantity: 1,
      buy: 1,
      sell: 10_000_000,
      recentSale: null,
    },
    jobFee: 0,
    materials: [{ typeId, name: 'Isogen', quantity, sell: 50 }],
  });
}

const BLUEPRINT: AppraisalItem = {
  typeId: 500,
  name: 'Some Blueprint',
  quantity: 1,
  buy: null,
  sell: null,
  contractOnly: true,
  contractEach: 1_000,
};

describe('appraisalSellGroups refining and listing the minerals', () => {
  it('reprocesses a stack whose minerals pay more listed than the stack itself', () => {
    const stack = oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 });
    const g = plan([stack]);
    expect(ids(g.refine)).toEqual([1]);
    expect(ids(g.list)).toEqual([ISOGEN]);
    expect(g.figures.get(stack)?.net).toBeCloseTo(300_000 * (1 - 0.075 - 0.03), 0);
    expect(g.minerals).toEqual([
      expect.objectContaining({ typeId: ISOGEN, kept: 0, surplus: 1_000, to: 'list' }),
    ]);
  });

  it('lists the stack when that pays more than listing its minerals', () => {
    const g = plan([oreStack(1, [ISOGEN], { buy: 100_000, sell: 120_000 })]);
    expect(ids(g.list)).toEqual([1]);
    expect(g.refine).toEqual([]);
    expect(g.minerals).toEqual([]);
  });

  it('never counts on listed minerals when selling everything now', () => {
    const stack = oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 });
    const g = plan([stack], { freeSlots: 0, clearOut: true });
    expect(ids(g.refine)).toEqual([1]);
    expect(g.figures.get(stack)?.net).toBeCloseTo(150_000 * (1 - 0.075), 0);
    expect(g.minerals).toEqual([expect.objectContaining({ typeId: ISOGEN, to: 'sellNow' })]);
    expect(g.slotsUsed).toBe(0);
  });

  it('counts one order slot for a mineral, however many stacks yield it', () => {
    const g = plan(
      [
        oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 }),
        oreStack(2, [ISOGEN], { buy: 150_000, sell: 300_000 }),
      ],
      { freeSlots: 1 }
    );
    expect(ids(g.refine)).toEqual([1, 2]);
    expect(g.wait).toEqual([]);
    expect(g.slotsUsed).toBe(1);
  });

  it('lists the stack itself when its minerals need more order slots than are free', () => {
    const g = plan([oreStack(1, [ISOGEN, MEXALLON], { buy: 150_000, sell: 300_000 })], {
      freeSlots: 1,
    });
    expect(ids(g.list)).toEqual([1]);
    expect(g.refine).toEqual([]);
  });

  it('keeps the minerals a build needs and takes them off what to buy', () => {
    const g = plan([BLUEPRINT, oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 })], {
      blueprints: blueprintNeeding(ISOGEN, 1_200),
    });
    expect(g.minerals).toEqual([
      expect.objectContaining({ typeId: ISOGEN, kept: 1_000, surplus: 0 }),
    ]);
    expect(g.toBuy).toEqual([expect.objectContaining({ typeId: ISOGEN, quantity: 200 })]);
    expect(g.toBuy[0].cost).toBe(200 * 50);
  });

  it('takes no order slot for a mineral the build uses up', () => {
    const g = plan([BLUEPRINT, oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 })], {
      blueprints: blueprintNeeding(ISOGEN, 5_000),
      freeSlots: 0,
    });
    expect(ids(g.refine)).toEqual([1]);
    expect(g.slotsUsed).toBe(0);
    expect(g.minerals).toEqual([expect.objectContaining({ kept: 1_000, surplus: 0 })]);
  });

  it("tags the slow mineral's own row, not the stack it came from", () => {
    const stack = oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 });
    const g = plan([stack], { sales: (typeId) => sold(typeId === ISOGEN ? 10 : 5_000) });
    expect([...g.slow]).toEqual([[g.list[0], 'volume']]);
  });

  it('gives a mineral the build uses up no slot, even when a stack listed as is could have made more', () => {
    const listed = oreStack(1, [ISOGEN], { buy: 100_000, sell: 120_000 });
    const refined = oreStack(2, [ISOGEN], { buy: 150_000, sell: 300_000 });
    const g = plan([listed, refined, BLUEPRINT], {
      freeSlots: 1,
      blueprints: blueprintNeeding(ISOGEN, 1_000),
    });
    expect(ids(g.list)).toEqual([1]);
    expect(ids(g.refine)).toEqual([2]);
    expect(g.wait).toEqual([]);
    expect(g.slotsUsed).toBe(1);
  });

  const nameOf = () => 'Isogen';

  it('adds a row to the sell order list for each mineral it lists', () => {
    const g = plan([oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 })], {
      nameOf,
      pricePercent: 90,
    });
    expect(g.list).toEqual([
      { typeId: ISOGEN, name: 'Isogen', quantity: 1_000, buy: 200, sell: 300 },
    ]);
    expect(g.figures.get(g.list[0]!)?.net).toBeCloseTo(1_000 * 299.9 * 0.9 * (1 - 0.105), -3);
    expect(g.slotsUsed).toBe(1);
  });

  it('merges a listed mineral into the pasted stack of the same type', () => {
    const pasted = item({ typeId: ISOGEN, name: 'Isogen', quantity: 500, buy: 200, sell: 300 });
    const alone = plan([pasted]).figures.get(pasted)!;
    const g = plan([pasted, oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 })], { nameOf });
    expect(g.list.map((i) => [i.typeId, i.quantity])).toEqual([[ISOGEN, 1_500]]);
    expect(g.figures.get(g.list[0]!)?.net).toBeCloseTo(alone.net * 3, -3);
    expect(g.slotsUsed).toBe(1);
  });

  it('adds sell-now minerals to the sell now list', () => {
    const g = plan([oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 })], {
      nameOf,
      freeSlots: 0,
      clearOut: true,
    });
    expect(g.sellNow.map((i) => [i.typeId, i.quantity])).toEqual([[ISOGEN, 1_000]]);
    expect(g.figures.get(g.sellNow[0]!)?.reason).toBe('noSlot');
  });

  it('never says to reprocess a stack too small to give anything back', () => {
    const stub = oreStack(1, [ISOGEN], { buy: 0, sell: 0 }, { quantity: 2, buy: null, sell: 5 });
    const g = plan([stub]);
    expect(g.refine).toEqual([]);
    expect(g.unsold).toEqual([stub]);
  });

  const ore = () => oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 });
  const isogen = (sell: number) =>
    item({ typeId: ISOGEN, name: 'Isogen', quantity: 500, buy: 200, sell });
  const rowsOf = (rows: readonly AppraisalItem[]) => rows.map((i) => [i.typeId, i.quantity]);

  it('lists a stack too small to reprocess as it is, however dear', () => {
    const stub = oreStack(1, [ISOGEN], { buy: 0, sell: 0 }, { quantity: 50, sell: 5_000 });
    stub.refine!.unitsLeftOver = 50;
    const g = plan([stub]);
    expect(g.refine).toEqual([]);
    expect(ids(g.list)).toEqual([1]);
  });

  it('sells a mineral surplus too small to be worth the broker fee', () => {
    const g = plan([BLUEPRINT, ore()], { nameOf, blueprints: blueprintNeeding(ISOGEN, 999) });
    expect(g.list).toEqual([]);
    expect(rowsOf(g.sellNow)).toEqual([[ISOGEN, 1]]);
    expect(g.slotsUsed).toBe(0);
  });

  it('sells a mineral that cannot be undercut, and takes no slot for it', () => {
    const stack = ore();
    stack.refine!.detail!.materialSellPrices = { [ISOGEN]: 200.01 };
    const g = plan([stack], { nameOf, freeSlots: 0 });
    expect(ids(g.refine)).toEqual([1]);
    expect(rowsOf(g.sellNow)).toEqual([[ISOGEN, 1_000]]);
    expect(g.figures.get(g.sellNow[0]!)?.reason).toBe('noRoomAboveBuy');
    expect(g.slotsUsed).toBe(0);
  });

  it('names a mineral nobody buys or sells as left out, never drops it', () => {
    const stack = ore();
    stack.refine!.detail!.materialPrices = {};
    stack.refine!.detail!.materialSellPrices = {};
    const g = plan([stack], { nameOf });
    expect(rowsOf(g.unsold)).toEqual([[ISOGEN, 1_000]]);
    expect(g.minerals).toEqual([expect.objectContaining({ to: null })]);
  });

  it('names a type once when both the pasted stack and its mineral are unsellable', () => {
    const dead = item({ typeId: ISOGEN, name: 'Isogen', quantity: 500, buy: null, sell: null });
    const g = plan([dead, ore()], { nameOf });
    expect(ids(g.unsold)).toEqual([ISOGEN]);
  });

  it('prices a mineral off the pasted stack of the same type, so they never split', () => {
    const g = plan([isogen(200.01), ore()], { nameOf });
    expect(g.list).toEqual([]);
    expect(rowsOf(g.sellNow)).toEqual([[ISOGEN, 1_500]]);
  });

  it('judges a merged sell order slow on everything in it', () => {
    const g = plan([isogen(300), ore()], {
      nameOf,
      sales: (typeId) => sold(typeId === ISOGEN ? 200 : 5_000),
    });
    expect([...g.slow]).toEqual([[g.list[0], 'volume']]);
  });

  it('turns a stack in when the listing that would beat the reward is not on offer', () => {
    const turnIn = lookup([offer({ iskPerInterval: 200, totalPerItem: 200 })]);
    const full = plan([ore()], { turnIn, freeSlots: 0, clearOut: true });
    expect(ids(full.turnIn)).toEqual([1]);
    const underMin = plan([ore()], { turnIn, minGain: { unit: 'isk', value: 1_000_000 } });
    expect(ids(underMin.turnIn)).toEqual([1]);
  });

  it('fills slots by what each order adds, not what each stack adds', () => {
    const two = oreStack(1, [ISOGEN, MEXALLON], { buy: 150_000, sell: 300_000 });
    const g = plan([two, bulk({ typeId: 2 }), bulk({ typeId: 3 })], { freeSlots: 2 });
    expect(ids(g.list)).toEqual([2, 3]);
    expect(ids(g.wait)).toEqual([1]);
  });

  const fallbackRefined = () =>
    oreStack(1, [ISOGEN], { buy: 150_000, sell: 150_000 }, { sell: null });

  it('reserves no slot for a mineral that pays more sold now', () => {
    const stack = oreStack(1, [ISOGEN, MEXALLON], { buy: 13_900, sell: 23_950 }, { buy: 1 });
    stack.sell = null;
    stack.refine!.detail!.materialPrices = { [ISOGEN]: 3.9, [MEXALLON]: 10 };
    stack.refine!.detail!.materialSellPrices = { [ISOGEN]: 3.95, [MEXALLON]: 20 };
    const g = plan([stack], { freeSlots: 1 });
    expect(ids(g.refine)).toEqual([1]);
    expect(rowsOf(g.list)).toEqual([[MEXALLON, 1_000]]);
    expect(rowsOf(g.sellNow)).toEqual([[ISOGEN, 1_000]]);
  });

  it('values merged minerals only as deep as the buy orders go', () => {
    const walk = { topBid: 200, topBidTakes: 100, filled: 100, unsold: 900, movedPrice: true };
    const shallow = item({
      typeId: ISOGEN,
      name: 'Isogen',
      quantity: 1_000,
      buy: 200,
      sell: null,
      buyWalk: walk,
    });
    const g = plan([shallow, ore()], { nameOf });
    expect(rowsOf(g.sellNow)).toEqual([[ISOGEN, 2_000]]);
    expect(g.figures.get(g.sellNow[0]!)?.net).toBeCloseTo(100 * 200 * (1 - 0.075), 0);
  });

  it('gives a spare slot to a mineral that pays more listed', () => {
    const g = plan([fallbackRefined()], { nameOf, freeSlots: 5 });
    expect(rowsOf(g.list)).toEqual([[ISOGEN, 1_000]]);
    expect(g.slotsUsed).toBe(1);
  });

  it('blames a sold mineral on the slots or the minimum gain, whichever it was', () => {
    const reasonOf = (options: Partial<AppraisalSellPlanOptions>) => {
      const g = plan([fallbackRefined()], { nameOf, ...options });
      return g.figures.get(g.sellNow[0]!)?.reason;
    };
    expect(reasonOf({ freeSlots: 0 })).toBe('noSlot');
    expect(reasonOf({ minGain: { unit: 'isk', value: 1_000_000 } })).toBe('belowMin');
  });

  it('does not list what the broker fee would turn into a loss', () => {
    const g = plan([item({ typeId: 1, quantity: 2, buy: null, sell: 5 })]);
    expect(g.list).toEqual([]);
    expect(g.wait).toEqual([]);
    expect(g.slotsUsed).toBe(0);
    expect(g.unsold.map((i) => i.typeId)).toEqual([1]);
  });
});

describe('daysToClear', () => {
  it('rounds up the days regional sales take to clear the pile', () => {
    expect(daysToClear(12_000, 480)).toBe(25);
    expect(daysToClear(10, 4)).toBe(3);
  });

  it('is null when nothing sells here', () => {
    expect(daysToClear(10, 0)).toBeNull();
  });
});

describe('appraisalRowTurnIn', () => {
  const rowOf = (i: AppraisalItem) => buildAppraisal([i], 100).rows[0]!;

  it('prices the pile turned in against Sell now for the same units', () => {
    const turnIn = appraisalRowTurnIn(
      rowOf(item({ typeId: 1, buy: 50 })),
      'buy',
      lookup([offer()])
    );
    expect(turnIn).toMatchObject({ sellNow: 500, over: 100, beats: true });
    expect(turnIn?.reward.total).toBe(600);
  });

  it('is null for an item with no Active offer, or one the objective takes no more of', () => {
    expect(appraisalRowTurnIn(rowOf(item({ typeId: 2 })), 'buy', lookup([offer()]))).toBeNull();
    expect(
      appraisalRowTurnIn(rowOf(item({ typeId: 1 })), 'buy', lookup([offer({ remaining: 0 })]))
    ).toBeNull();
  });

  it("counts only what the Character's cap still takes, and compares Sell now for those units", () => {
    const turnIn = appraisalRowTurnIn(
      rowOf(item({ typeId: 1, buy: 50 })),
      'buy',
      lookup([offer({ maxPerParticipant: 10 })], { 'obj-1': 6 })
    );
    expect(turnIn?.reward.quantity).toBe(4);
    expect(turnIn).toMatchObject({ sellNow: 200, over: 40, beats: true });
  });

  it('does not beat selling on a tie', () => {
    expect(
      appraisalRowTurnIn(rowOf(item({ typeId: 1, buy: 60 })), 'buy', lookup([offer()]))?.beats
    ).toBe(false);
  });
});

describe('appraisalSellGroups total', () => {
  const netSum = (g: ReturnType<typeof plan>, lists: readonly (readonly AppraisalItem[])[]) =>
    lists.flat().reduce((total, row) => total + (g.figures.get(row)?.net ?? 0), 0);

  it('adds up what every sale step brings in', () => {
    const g = plan([item({ typeId: 1 }), item({ typeId: 2, sell: null })]);
    expect(g.total).toBeCloseTo(netSum(g, [g.list, g.sellNow]), 6);
  });

  it('counts reprocessed minerals once, on the rows that sell them', () => {
    const g = plan([oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 })]);
    expect(ids(g.refine)).toEqual([1]);
    expect(g.total).toBeCloseTo(netSum(g, [g.list, g.sellNow]), 6);
  });

  it('counts a build as its sale less only what has to be bought and the fee', () => {
    const owned: AppraisalItem = {
      typeId: ISOGEN,
      name: 'Isogen',
      quantity: 40,
      buy: 40,
      sell: 50,
    };
    const g = plan([BLUEPRINT, owned], { blueprints: blueprintNeeding(ISOGEN, 100) });
    const built = g.figures.get(g.build[0]!)!.net;
    expect(g.toBuy.map((material) => material.quantity)).toEqual([60]);
    expect(g.total).toBeCloseTo(built + 40 * 50, 6);
  });
});

describe('appraisalSellGroups slow build products and own mineral orders', () => {
  it('tags a build whose product hardly sells, and says which product', () => {
    const g = plan([BLUEPRINT], {
      blueprints: blueprintNeeding(ISOGEN, 1),
      sales: (typeId) => (typeId === 900 ? sold(0, { daysWithTrades: 0 }) : sold(1_000_000)),
    });
    expect([...g.slow]).toEqual([[g.build[0], 'fewDays']]);
    expect(g.figures.get(g.build[0]!)?.sells).toEqual({ typeId: 900, quantity: 1 });
  });

  it('matches a mineral order of your own instead of undercutting it', () => {
    const stack = oreStack(1, [ISOGEN], { buy: 150_000, sell: 300_000 });
    const detail = { ...stack.refine!.detail!, ownSellTypeIds: [ISOGEN] };
    const g = plan([{ ...stack, refine: { ...stack.refine!, detail } }]);
    expect(g.list).toMatchObject([{ typeId: ISOGEN, sellIsOwn: true }]);
  });
});
