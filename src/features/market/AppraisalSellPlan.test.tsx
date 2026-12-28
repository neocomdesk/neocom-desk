import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { buildAppraisal, type AppraisalItem } from '@/engine/market/appraisal';
import {
  appraisalSellGroups,
  type AppraisalSellPlanOptions,
} from '@/engine/market/appraisalSellGroups';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import { TRADE_HUBS } from '@/market/hubs';
import { AppraisalSellPlan } from './AppraisalSellPlan';
import type { CopyListTexts } from './useAppraisalCopyLists';

const phone = vi.hoisted(() => ({ value: false }));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => phone.value }));
beforeEach(() => {
  phone.value = false;
});

const ITEM: AppraisalItem = {
  typeId: 1,
  name: 'Hobgoblin II',
  quantity: 20,
  buy: 100_000,
  sell: 200_000,
};

function lists(
  listText: string,
  items: AppraisalItem[] = [ITEM],
  options: Partial<AppraisalSellPlanOptions> = {}
): CopyListTexts {
  const empty = { count: 0, text: '' };
  return {
    sellNow: empty,
    list: { count: 1, text: listText },
    refine: empty,
    turnIn: empty,
    multibuy: empty,
    build: empty,
    traders: [],
    groups: appraisalSellGroups(buildAppraisal(items, 100), {
      fees: { accountingLevel: 0, brokerRelationsLevel: 0, standing: ZERO_STANDINGS },
      pricePercent: 100,
      ...options,
    }),
  };
}

function plan(copyLists: CopyListTexts) {
  return (
    <AppraisalSellPlan
      open
      onClose={() => {}}
      copyLists={copyLists}
      onCopy={async () => true}
      settings={{
        hub: TRADE_HUBS[0]!,
        onHubPicked: () => {},
        minGain: { unit: 'isk', value: 0 },
        onMinGainChange: () => {},
        freeSlots: null,
        slotsOverride: null,
        orderSlots: null,
        onFreeSlotsChange: () => {},
      }}
      clearOut={false}
      onClearOutChange={() => {}}
      sales={() => null}
      buildSite={{ facility: 'raitaru', system: 'Somewhere' }}
      mineralNames={new Map([[37, 'Isogen']])}
    />
  );
}

describe('AppraisalSellPlan', () => {
  it('drops a Copied mark once the copied list changes', async () => {
    const { rerender } = render(plan(lists('Hobgoblin II\t199900')));
    const section = screen.getByRole('region', { name: /Sell order/ });
    await userEvent.click(within(section).getByRole('button', { name: 'Copy list' }));
    expect(within(section).getAllByText('Copied')).not.toHaveLength(0);

    rerender(plan(lists('Hobgoblin II\t189900')));
    expect(
      within(screen.getByRole('heading', { name: /Sell order/ })).queryByText('Copied')
    ).not.toBeInTheDocument();
  });

  it('marks each Sell now row with why it is not a sell order, and keys the marks', () => {
    const narrow = { typeId: 2, name: 'Warrior II', quantity: 20, buy: 100_000, sell: 100_500 };
    const unlisted = { typeId: 3, name: 'Acolyte II', quantity: 20, buy: 100_000, sell: null };
    render(plan(lists('Hobgoblin II\t199900', [ITEM, narrow, unlisted])));
    const sellNow = screen.getByRole('region', { name: /Sell now/ });
    expect(
      within(sellNow).getByRole('img', { name: /ISK less after broker fee/ })
    ).toBeInTheDocument();
    expect(
      within(sellNow).getByRole('img', { name: /Nobody sells this here/ })
    ).toBeInTheDocument();
    expect(within(sellNow).getByText('Less by listing')).toBeInTheDocument();
    expect(within(sellNow).getByText('No sell orders')).toBeInTheDocument();
    const list = screen.getByRole('region', { name: /Sell order/ });
    expect(within(list).queryByRole('img')).not.toBeInTheDocument();
  });

  it('marks a sell order that gains too little, or found no free slot', () => {
    const { unmount } = render(
      plan(lists('', [ITEM], { minGain: { unit: 'isk', value: 100_000_000 } }))
    );
    const sellNow = screen.getByRole('region', { name: /Sell now/ });
    expect(
      within(sellNow).getByRole('img', { name: /below your minimum gain/ })
    ).toBeInTheDocument();
    unmount();
    render(plan(lists('', [ITEM], { freeSlots: 0, clearOut: true })));
    expect(
      within(screen.getByRole('region', { name: /Sell now/ })).getByRole('img', {
        name: /no order slot is free/,
      })
    ).toBeInTheDocument();
  });

  it('sorts each section by item name first', () => {
    const items = [
      { typeId: 4, name: 'Warrior II', quantity: 1, buy: 100_000, sell: 200_000 },
      { typeId: 5, name: 'Acolyte II', quantity: 1, buy: 100_000, sell: 200_000 },
    ];
    render(plan(lists('', items)));
    const rows = within(screen.getByRole('region', { name: /Sell order/ })).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Item'),
      expect.stringContaining('Acolyte II'),
      expect.stringContaining('Warrior II'),
    ]);
  });
});

describe('AppraisalSellPlan reprocessing', () => {
  const ore: AppraisalItem = {
    typeId: 1,
    name: 'Compressed Omber',
    quantity: 1_000,
    buy: 100,
    sell: 150,
    refine: {
      valueAtFullPrice: 200_000,
      pricedAll: true,
      unitsLeftOver: 0,
      sellValueAtFullPrice: 300_000,
      sellPricedAll: true,
      detail: {
        portionSize: 100,
        materials: [{ typeId: 37, quantity: 100 }],
        efficiency: 1,
        materialPrices: { 37: 200 },
        materialSellPrices: { 37: 300 },
      },
    },
  };

  it('names what comes out and sends listed minerals to the Sell order step', async () => {
    render(plan(lists('Isogen\t299.90', [ore], { nameOf: () => 'Isogen' })));
    const reprocess = within(screen.getByRole('region', { name: /\. Reprocess/ }));
    const cells = within(reprocess.getByRole('table', { name: 'What comes out' })).getAllByRole(
      'row'
    )[1]!.textContent;
    expect(cells).toContain('Isogen');
    expect(cells).toContain('1,000');
    expect(
      within(reprocess.getByRole('table', { name: 'What comes out' })).getByRole('columnheader', {
        name: /To list/,
      })
    ).toBeInTheDocument();
    const sell = within(screen.getByRole('region', { name: /Sell order/ }));
    expect(sell.getByRole('button', { name: 'Copy list' })).toBeInTheDocument();
    const row = sell.getByRole('row', { name: /Isogen/ });
    expect(row).toHaveTextContent('1,000');
    await userEvent.hover(within(row).getByText('Reprocessed'));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      '1,000 of these come from reprocessing.'
    );
  });

  it('totals reprocessed ISK only where the minerals are sold', () => {
    render(plan(lists('Isogen\t299.90', [ore], { nameOf: () => 'Isogen' })));
    const header = (name: RegExp) =>
      within(screen.getByRole('region', { name })).getByRole('heading', { level: 3 }).parentElement;
    expect(header(/\. Reprocess/)).not.toHaveTextContent('ISK');
    expect(header(/Sell order/)).toHaveTextContent('ISK');
  });

  it('blocks copying while new prices load', () => {
    render(<AppraisalSellPlan {...plan(lists('Hobgoblin II\t199900')).props} repricing />);
    const section = within(screen.getByRole('region', { name: /Sell order/ }));
    expect(section.getByRole('button', { name: 'Copy list' }).closest('[inert]')).not.toBeNull();
  });

  it('names the stacks it leaves out', async () => {
    const unpriced = { typeId: 9, name: 'Old Booster', quantity: 1, buy: null, sell: null };
    render(plan(lists('', [ITEM, unpriced])));
    await userEvent.click(
      screen.getByRole('button', { name: /^Left out of the plan/, expanded: false })
    );
    expect(screen.getByText('Old Booster')).toBeInTheDocument();
  });

  it('states the hub, yield and tax the plan assumes', () => {
    render(plan(lists('', [ore])));
    expect(screen.getByRole('button', { name: /Jita · 50% yield · 0% tax/ })).toBeInTheDocument();
  });
});

describe('AppraisalSellPlan blueprints', () => {
  it('shows what to build, what to keep for it and what to contract', () => {
    const copy = (typeId: number, name: string, contractEach: number): AppraisalItem => ({
      typeId,
      name,
      quantity: 1,
      buy: null,
      sell: null,
      contractOnly: true,
      contractEach,
    });
    const items = [
      copy(100, 'Pacifier Blueprint', 1_000),
      copy(101, 'Phantasm Blueprint', 5_000),
      { typeId: 35, name: 'Pyerite', quantity: 500, buy: 8, sell: 10 },
    ];
    const blueprints = (typeId: number) =>
      typeId === 100
        ? {
            product: {
              typeId: 200,
              name: 'Pacifier',
              quantity: 1,
              buy: 900_000,
              sell: 1_000_000,
              recentSale: null,
            },
            jobFee: 0,
            materials: [
              { typeId: 35, name: 'Pyerite', quantity: 200, sell: 10 },
              { typeId: 36, name: 'Mexallon', quantity: 30, sell: 100 },
            ],
          }
        : null;
    render(plan(lists('', items, { blueprints })));
    const section = (name: RegExp) => within(screen.getByRole('region', { name }));
    expect(section(/\. Build/).getByText('Pacifier Blueprint')).toBeInTheDocument();
    expect(section(/Keep for build/).getByText('200')).toBeInTheDocument();
    const toBuy = within(screen.getByRole('table', { name: 'To buy' }));
    expect(toBuy.queryByText('Pyerite')).not.toBeInTheDocument();
    expect(toBuy.getByText('Mexallon')).toBeInTheDocument();
    expect(toBuy.getByText('3,000.00 ISK')).toBeInTheDocument();
    expect(section(/Contract/).getByText('Phantasm Blueprint')).toBeInTheDocument();
  });
});

describe('AppraisalSellPlan figures and phone layout', () => {
  const blueprint: AppraisalItem = {
    typeId: 100,
    name: 'Widget Blueprint',
    quantity: 1,
    buy: null,
    sell: null,
    contractOnly: true,
    contractEach: 1_000,
  };
  const build = (materials: number) => ({
    blueprints: () => ({
      product: {
        typeId: 200,
        name: 'Widget',
        quantity: 1,
        buy: 1,
        sell: 1_000_000,
        recentSale: null,
      },
      jobFee: 0,
      materials: Array.from({ length: materials }, (_, at) => ({
        typeId: 300 + at,
        name: `Part ${at + 1}`,
        quantity: 1,
        sell: 10,
      })),
    }),
  });
  const withToBuy = (materials: number): CopyListTexts => {
    const texts = lists('', [blueprint], build(materials));
    return { ...texts, build: { count: materials, text: 'Part 1 1' } };
  };

  it('states what the whole plan brings in', () => {
    render(plan(lists('', [{ ...ITEM, sell: null }])));
    expect(screen.getByText('Total').parentElement?.parentElement).toHaveTextContent(
      '1,850,000.00 ISK'
    );
  });

  it('says which copy a build assumed, and where the job runs', async () => {
    const options = build(1);
    const held = { ...options.blueprints(), copy: { copies: 1, runs: 5, me: 10 } };
    render(plan(lists('', [blueprint], { blueprints: () => held })));
    const section = within(screen.getByRole('region', { name: /\. Build/ }));
    expect(section.getByText('BPC 5 runs, ME 10')).toBeInTheDocument();
    await userEvent.hover(section.getByRole('button', { name: 'How Build works' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Job fee at Raitaru in Somewhere.'
    );
  });

  it('names no copy when only some of the pasted ones are held', () => {
    const options = build(1);
    const held = { ...options.blueprints(), copy: { copies: 1, runs: 5, me: 10 } };
    render(plan(lists('', [{ ...blueprint, quantity: 2 }], { blueprints: () => held })));
    expect(screen.queryByText(/BPC/)).not.toBeInTheDocument();
  });

  it('copies the shopping list from beside To buy, not from the step heading', () => {
    render(plan(withToBuy(2)));
    const section = within(screen.getByRole('region', { name: /\. Build/ }));
    const button = section.getByRole('button', { name: 'Copy list' });
    expect(button.closest('div')?.parentElement).toContainElement(
      section.getByRole('heading', { name: /^To buy/ })
    );
    expect(section.getByRole('table', { name: 'To buy' })).toBeInTheDocument();
  });

  it('folds a long To buy list away until asked', async () => {
    render(plan(withToBuy(7)));
    const section = within(screen.getByRole('region', { name: /\. Build/ }));
    expect(section.queryByRole('table', { name: 'To buy' })).not.toBeInTheDocument();
    expect(section.getByRole('heading', { name: /^To buy/ })).toHaveTextContent('7 · 70');
    await userEvent.click(section.getByRole('button', { name: 'To buy', expanded: false }));
    expect(section.getByRole('table', { name: 'To buy' })).toBeInTheDocument();
  });

  it('labels each gain on a phone, where the column headers are gone', () => {
    phone.value = true;
    render(plan(lists('', [ITEM])));
    const step = within(screen.getByRole('region', { name: /Sell order/ }));
    expect(step.getByText('by listing')).toBeInTheDocument();
  });

  it('puts each step total in its header and leaves labels to the columns on desktop', () => {
    render(plan(lists('', [ITEM])));
    const step = within(screen.getByRole('region', { name: /Sell order/ }));
    expect(step.getByRole('heading', { level: 3 }).parentElement).toHaveTextContent('ISK');
    expect(step.queryByText('by listing')).not.toBeInTheDocument();
  });

  it('keeps how to act on a step behind its help button', async () => {
    render(plan(lists('', [ITEM])));
    const step = within(screen.getByRole('region', { name: /Sell order/ }));
    expect(screen.queryByText(/Paste into a bulk sell order/)).not.toBeInTheDocument();
    await userEvent.hover(step.getByRole('button', { name: 'How Sell order works' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/Paste into a bulk sell order/);
  });
});
