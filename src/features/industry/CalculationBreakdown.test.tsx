import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { BuildResult } from '@/engine/industry/types';
import { CalculationBreakdown, type BreakdownContext } from './CalculationBreakdown';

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
  profit: 420,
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

function renderBreakdown(context: Partial<BreakdownContext> = {}, result = RESULT) {
  render(
    <CalculationBreakdown
      open
      onClose={() => {}}
      result={result}
      figures={{
        profit: result.profit === null ? null : result.profit - (context.forgone ?? 0),
        iskPerHour: result.iskPerHour,
      }}
      context={{ ...CONTEXT, ...context }}
    />
  );
}

describe('CalculationBreakdown: the buy-order placement fee (issue #6167)', () => {
  const openMaterials = () =>
    userEvent.click(screen.getByRole('button', { name: /Material cost/ }));

  it('names the broker fee folded into Buy order material prices, at the plan rate', async () => {
    renderBreakdown();
    await openMaterials();
    expect(screen.getByText(/Broker fee for placing those buy orders: 1\.5%/)).toBeInTheDocument();
  });

  it('names the Safety Tax too at a hub that charges one', async () => {
    renderBreakdown({ standing: { factionStanding: 0, corpStanding: 0, safetyTaxPct: 5 } });
    await openMaterials();
    expect(
      screen.getByText(/Broker fee and Safety Tax for placing those buy orders: 6\.5%/)
    ).toBeInTheDocument();
  });

  it('says nothing about it on Buy now', async () => {
    renderBreakdown({ materialPriceBasis: 'sell' });
    await openMaterials();
    expect(screen.queryByText(/placing those buy orders/)).not.toBeInTheDocument();
  });
});

describe('CalculationBreakdown: the receipt', () => {
  it('adds up from the sale to the profit', () => {
    renderBreakdown();
    expect(screen.getByRole('button', { name: /Rifter sale.*1,000/ })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(screen.getByRole('button', { name: /Sales tax and broker fee.*-15/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Material cost.*-500/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Total job cost.*-65/ })).toBeTruthy();
    expect(screen.getByText('Profit').nextElementSibling).toHaveTextContent('420');
  });

  it('charges your own materials as their own line on resale value', () => {
    renderBreakdown({ forgone: 100 });
    expect(screen.getByRole('button', { name: /Your materials.*-100/ })).toBeTruthy();
    expect(screen.getByText('Profit').nextElementSibling).toHaveTextContent('320');
  });

  it('shows only costs, which add up, when there is no profit', () => {
    renderBreakdown({}, { ...RESULT, profit: null, revenue: null });
    expect(screen.queryByRole('button', { name: /Sales tax|Rifter sale/ })).toBeNull();
    expect(screen.getByText('Total cost').nextElementSibling).toHaveTextContent('565');
    expect(screen.getByText(/Rifter has no buy-now price/)).toBeInTheDocument();
  });
});
