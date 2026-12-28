import { describe, expect, it } from 'vitest';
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

  it('names what comes out and sends listed minerals to the Sell order step', () => {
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
    expect(sell.getByText('Includes from reprocessing: 1,000 Isogen')).toBeInTheDocument();
    expect(sell.getByRole('button', { name: 'Copy list' })).toBeInTheDocument();
    expect(sell.getByRole('row', { name: /Isogen/ })).toHaveTextContent('1,000');
  });

  it('totals reprocessed ISK only where the minerals are sold', () => {
    render(plan(lists('Isogen\t299.90', [ore], { nameOf: () => 'Isogen' })));
    expect(screen.getByRole('link', { name: /^Reprocess/ })).not.toHaveTextContent('ISK');
    expect(screen.getByRole('link', { name: /^Sell order/ })).toHaveTextContent('ISK');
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
            },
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
    expect(toBuy.getByText('3,000 ISK')).toBeInTheDocument();
    expect(section(/Contract/).getByText('Phantasm Blueprint')).toBeInTheDocument();
  });
});
