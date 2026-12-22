import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { configureClipboard } from '@/lib/clipboard';
import '@/i18n';
import type { BuildResult } from '@/engine/industry/types';
import { BreakEvenPopover } from './BreakEvenPopover';
import type { BreakdownContext } from './CalculationBreakdown';

const CONTEXT: BreakdownContext = {
  hubName: 'Jita',
  materialPriceBasis: 'buy',
  me: 10,
  isReaction: false,
  accountingLevel: 0,
  brokerRelationsLevel: 5,
  systemCostIndex: 0.023,
  costIndexSystemName: 'Jita',
  productName: 'Rifter',
  productQuantity: 10,
  productUnitPrice: 100000,
};

const RESULT: BuildResult = {
  materials: [],
  seconds: 3600,
  jobFee: { eiv: 1000, grossCost: 50, sccSurcharge: 10, facilityTax: 5, total: 65 },
  materialCost: 500,
  totalCost: 565,
  buyCost: 1000,
  revenue: 1000,
  salesTax: 10,
  brokerFee: 5,
  netRevenue: 985,
  profit: 435,
  marginPct: 77,
  iskPerHour: 435,
  grossProfit: 460,
  grossMargin: 82,
  grossIskPerHour: 460,
  breakEvenPrice: 92.5,
  unpricedMaterials: [],
  unpriceable: false,
  recommendation: 'build',
};

async function renderPopover(context: Partial<BreakdownContext> = {}) {
  render(
    <BreakEvenPopover
      result={RESULT}
      breakEvenPrice={RESULT.breakEvenPrice}
      context={{ ...CONTEXT, ...context }}
    />
  );
  await userEvent.click(screen.getByRole('button', { name: 'About Break-even' }));
}

describe('BreakEvenPopover: lowest listing price (issue #7744)', () => {
  const type = async (text: string) => {
    await userEvent.type(screen.getByRole('textbox', { name: /Target margin/ }), text);
  };

  it('solves a unit price, copies only that number and never invents a hub price', async () => {
    const written: string[] = [];
    configureClipboard(async (text) => {
      written.push(text);
    });
    await renderPopover({ hubSellPrice: null });
    expect(screen.getByRole('button', { name: 'Copy price' })).toBeDisabled();
    await type('10');
    expect(screen.getByText('No Jita price to compare.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Copy price' }));
    expect(written).toHaveLength(1);
    expect(Number(written[0])).toBeGreaterThan(565 / 10);
    configureClipboard(null);
  });

  it('gives a reason and disables copy on invalid input', async () => {
    await renderPopover();
    await type('abc');
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a number from 0');
    expect(screen.getByRole('button', { name: 'Copy price' })).toBeDisabled();
  });

  it('shows a reason for incomplete costs or zero output and disables copy', async () => {
    await renderPopover({ costsIncomplete: true });
    expect(screen.getAllByText('Some costs have no price yet.')).not.toHaveLength(0);
    await type('10');
    expect(screen.getByRole('button', { name: 'Copy price' })).toBeDisabled();
  });

  it('says so when the job makes no units', async () => {
    await renderPopover({ productQuantity: 0 });
    await type('10');
    expect(screen.getAllByText('This job makes no units.')).not.toHaveLength(0);
  });

  it('recalculates on new costs, runs and basis while keeping the typed target', async () => {
    const view = (context: Partial<BreakdownContext>, totalCost: number) => (
      <BreakEvenPopover
        result={{ ...RESULT, totalCost }}
        breakEvenPrice={RESULT.breakEvenPrice}
        context={{ ...CONTEXT, ...context }}
      />
    );
    const { rerender } = render(view({}, 565_000));
    await userEvent.click(screen.getByRole('button', { name: 'About Break-even' }));
    await type('10');
    const solved = () => screen.getAllByText(/ISK per unit/)[0].textContent;
    const seen = [solved()];
    rerender(view({}, 900_000));
    seen.push(solved());
    rerender(view({ productQuantity: 20 }, 900_000));
    seen.push(solved());
    rerender(view({ productQuantity: 20, forgone: 100_000 }, 900_000));
    seen.push(solved());
    expect(new Set(seen).size).toBe(4);
    expect(screen.getByRole('textbox', { name: /Target margin/ })).toHaveValue('10');
  });

  it('prints the break-even sum with your own materials in the cost', async () => {
    await renderPopover({ forgone: 100 });
    expect(screen.getByText(/665 cost ÷ \(10 units/)).toBeInTheDocument();
  });

  it('names the 100 ISK broker minimum only when the order is small enough for it', async () => {
    await renderPopover();
    expect(screen.getByText(/at least 100 ISK/)).toBeInTheDocument();
  });

  it('leaves the minimum out of a large order', async () => {
    render(<BreakEvenPopover result={RESULT} breakEvenPrice={1_000_000} context={CONTEXT} />);
    await userEvent.click(screen.getByRole('button', { name: 'About Break-even' }));
    expect(screen.queryByText(/at least 100 ISK/)).toBeNull();
  });
});
