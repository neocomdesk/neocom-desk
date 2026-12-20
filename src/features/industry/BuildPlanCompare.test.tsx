import { afterEach, describe, it, expect, vi } from 'vitest';
import { NO_CHARACTER_MODIFIERS } from '@/engine/industry/characterModifiers';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { BuildPlanCompare } from './BuildPlanCompare';
import { useCompareHub } from './compareColumns';
import { PRICING_INPUTS_FIXTURE } from './pricingInputsFixtures.testutil';
import { useComparedBuildResults, type ComparedBuildRow } from './useComparedBuildResults';
import type { BuildPlanRecord } from '@/db';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { BuildResult } from '@/engine/industry/types';

const viewport = vi.hoisted(() => ({ desktop: true }));
vi.mock('@/lib/useIsDesktop', () => ({ useIsDesktop: () => viewport.desktop }));

vi.mock('@/market/fuzzwork', () => ({
  fetchOrderCounts: vi.fn(
    async () => new Map([[587, { buyOrders: 28, sellOrders: 44, buyVolume: 9, sellVolume: 8 }]])
  ),
}));

vi.mock('@/features/market/priceHistory', () => ({
  loadPriceHistory: vi.fn(async () => ({
    points: [
      {
        date: new Date().toISOString().slice(0, 10),
        average: 1,
        highest: 1,
        lowest: 1,
        volume: 1,
        orderCount: 300,
      },
    ],
    fetchedAt: 0,
  })),
}));

vi.mock('./useComparedBuildResults', async () => {
  const actual = await vi.importActual<typeof import('./useComparedBuildResults')>(
    './useComparedBuildResults'
  );
  return { ...actual, useComparedBuildResults: vi.fn() };
});

const mockedUseComparedBuildResults = vi.mocked(useComparedBuildResults);

const EMPTY_CATALOG: BlueprintCatalog = {
  entries: [],
  byBlueprintTypeID: new Map(),
  byProductTypeID: new Map(),
  typesById: {},
};

function plan(overrides: Partial<BuildPlanRecord> & { id: string }): BuildPlanRecord {
  return {
    characterId: 1,
    name: 'Plan',
    blueprintTypeID: 1,
    runs: 1,
    me: 0,
    te: 0,
    facility: 'npcStation',
    rigLevel: 'none',
    security: 'highsec',
    hubId: 'jita',
    updatedAt: 0,
    ...overrides,
  };
}

const RESULT: BuildResult = {
  materials: [],
  seconds: 7200,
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
  iskPerHour: 220,
  grossProfit: 460,
  grossMargin: 82,
  grossIskPerHour: 230,
  breakEvenPrice: 92.5,
  unpricedMaterials: [],
  unpriceable: false,
  recommendation: 'build',
};

function row(overrides: Partial<ComparedBuildRow> & { planId: string }): ComparedBuildRow {
  return {
    planName: 'Plan',
    productName: 'Widget',
    runs: 1,
    loading: false,
    result: null,
    groupResult: null,
    error: null,
    ...overrides,
  };
}

function renderCompare(rows: ComparedBuildRow[], onDone = vi.fn(), onOpenPlan = vi.fn()) {
  mockedUseComparedBuildResults.mockReturnValue(rows);
  return {
    onDone,
    onOpenPlan,
    ...render(
      <MemoryRouter>
        <BuildPlanCompare
          plans={rows.map((r) => plan({ id: r.planId }))}
          catalog={EMPTY_CATALOG}
          pi={null}
          ownedBlueprints={[]}
          modifiers={NO_CHARACTER_MODIFIERS}
          pricingInputs={PRICING_INPUTS_FIXTURE}
          onDone={onDone}
          onOpenPlan={onOpenPlan}
        />
      </MemoryRouter>
    ),
  };
}

describe('BuildPlanCompare', () => {
  afterEach(async () => {
    viewport.desktop = true;
    await useCompareHub.getState().setValue('plan');
  });

  it('shows a resolved row with every metric column', () => {
    renderCompare([
      row({
        planId: 'a',
        planName: 'Raven mission fit',
        productName: 'Raven',
        runs: 5,
        result: RESULT,
      }),
    ]);

    expect(screen.getByText('Raven mission fit')).toBeInTheDocument();
    expect(screen.getByText('Raven')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('2h 0m')).toBeInTheDocument();
    expect(screen.getByText('565')).toBeInTheDocument();
    expect(screen.getByText('420')).toBeInTheDocument();
    expect(screen.getByText('435')).toBeInTheDocument();
    expect(screen.getByText('77.0%')).toBeInTheDocument();
    expect(screen.getByText('220')).toBeInTheDocument();
  });

  it('shows an unresolved plan as "—" rather than dropping it, with an explanatory tooltip', () => {
    renderCompare([
      row({
        planId: 'a',
        planName: 'Orphan',
        productName: 'Mystery item',
        error: 'blueprint missing',
      }),
      row({ planId: 'b', planName: 'Fine', productName: 'Widget', result: RESULT }),
    ]);

    expect(screen.getByText('Orphan')).toBeInTheDocument();
    expect(screen.getByText('Fine')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.getByRole('button', { name: "Orphan couldn't be priced" })).toBeInTheDocument();
  });

  it('shows an unpriceable-but-computed plan with a tooltip, not just a silent "—"', () => {
    renderCompare([
      row({
        planId: 'a',
        planName: 'Rare hull',
        productName: 'Exotic component',
        result: {
          ...RESULT,
          profit: null,
          marginPct: null,
          iskPerHour: null,
          unpriceable: true,
          unpricedMaterials: [34],
        },
      }),
    ]);

    expect(screen.getByText('Rare hull')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: "Rare hull couldn't be priced" })
    ).toBeInTheDocument();
  });

  it('shows a loading indicator for a row still fetching', () => {
    renderCompare([row({ planId: 'a', planName: 'Loading plan', loading: true })]);
    expect(screen.getAllByText('…').length).toBeGreaterThan(0);
  });

  it('calls onDone when the Done action is clicked', async () => {
    const { onDone } = renderCompare([
      row({ planId: 'a', planName: 'A', result: RESULT }),
      row({ planId: 'b', planName: 'B', result: RESULT }),
    ]);
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalled();
  });

  it('calls onOpenPlan with the row planId when the plan name is clicked', async () => {
    const { onOpenPlan } = renderCompare([
      row({ planId: 'a', planName: 'Raven mission fit', result: RESULT }),
    ]);
    await userEvent.click(screen.getByRole('link', { name: 'Raven mission fit' }));
    expect(onOpenPlan).toHaveBeenCalledWith('a');
  });

  it('shows the buy orders of the plan product at its hub, and lets the picker add more columns', async () => {
    const catalog = {
      ...EMPTY_CATALOG,
      byBlueprintTypeID: new Map([[1, { productTypeID: 587 }]]),
    } as unknown as BlueprintCatalog;
    mockedUseComparedBuildResults.mockReturnValue([
      row({ planId: 'a', planName: 'Rifter run', productName: 'Rifter', result: RESULT }),
    ]);
    render(
      <MemoryRouter>
        <BuildPlanCompare
          plans={[plan({ id: 'a' })]}
          catalog={catalog}
          pi={null}
          ownedBlueprints={[]}
          modifiers={NO_CHARACTER_MODIFIERS}
          pricingInputs={PRICING_INPUTS_FIXTURE}
          onDone={vi.fn()}
          onOpenPlan={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(await screen.findByText('28')).toBeInTheDocument();
    expect(await screen.findByText('10')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Orders per day/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Buy orders/ })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Sell orders/ })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Columns' }));
    await userEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Sell orders' }));
    expect(await screen.findByText('44')).toBeInTheDocument();
  });

  it('always shows the hub picker, even with every hub column unticked', async () => {
    renderCompare([row({ planId: 'a', result: RESULT })]);
    await userEvent.click(screen.getByRole('button', { name: 'Columns' }));
    for (const name of [
      'Orders per day',
      'Buy orders',
      'Sell orders',
      'Units on buy orders',
      'Units on sell orders',
    ]) {
      const item = await screen.findByRole('menuitemcheckbox', { name });
      if (item.getAttribute('aria-checked') === 'true') await userEvent.click(item);
    }
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('combobox', { name: 'Market hub' })).toBeInTheDocument();
  });

  it('prices every plan at the picked hub, not only the hub order columns', async () => {
    await useCompareHub.getState().setValue('amarr');
    renderCompare([row({ planId: 'a', result: RESULT })]);
    await waitFor(() => {
      const last = mockedUseComparedBuildResults.mock.calls.at(-1)?.[0];
      expect(last?.plans.map((p) => p.hubId)).toEqual(['amarr']);
    });
  });
  describe('on a phone (issue #4786)', () => {
    it('lays the plans out as columns and each shown metric as a row, not as a scrolling table', () => {
      viewport.desktop = false;
      renderCompare([
        row({ planId: 'a', planName: 'Raven fit', productName: 'Raven', runs: 5, result: RESULT }),
        row({
          planId: 'b',
          planName: 'Rifter fit',
          productName: 'Rifter',
          runs: 2,
          result: { ...RESULT, totalCost: 900, profit: -50 },
        }),
      ]);

      const table = screen.getByRole('table', { name: 'Build Plan comparison' });
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map((h) => h.textContent)
      ).toEqual(['Raven fit', 'Rifter fit']);

      const cells = (name: RegExp) =>
        within(within(table).getByRole('row', { name }))
          .getAllByRole('cell')
          .map((c) => c.textContent ?? '');
      const [first, second] = cells(/Total cost/);
      expect(first).toContain('565');
      expect(second).toContain('900');
      const [firstProfit, secondProfit] = cells(/^Profit/);
      expect(firstProfit).toContain('420');
      expect(secondProfit).toContain('-50');
    });

    it('still opens a plan from its column heading', async () => {
      viewport.desktop = false;
      const { onOpenPlan } = renderCompare([
        row({ planId: 'a', planName: 'Raven fit', productName: 'Raven', result: RESULT }),
      ]);
      await userEvent.click(screen.getByRole('link', { name: 'Raven fit' }));
      expect(onOpenPlan).toHaveBeenCalledWith('a');
    });
  });
});

describe('BuildPlanCompare — saves vs buying', () => {
  const priced = (planId: string, planName: string, totalCost: number, buyCost: number | null) =>
    row({ planId, planName, result: { ...RESULT, totalCost, buyCost } });

  function savingCell(planName: string): HTMLElement {
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent ?? '');
    const index = headers.findIndex((h) => h.startsWith('Saves vs buying'));
    const tableRow = screen.getByRole('link', { name: planName }).closest('tr')!;
    return within(tableRow).getAllByRole('cell')[index]!;
  }

  it('shows the signed gap, its tone and its share of the buy price', () => {
    renderCompare([priced('a', 'Cheap', 880, 1000), priced('b', 'Dear', 1500, 1200)]);

    const cheap = savingCell('Cheap');
    expect(cheap).toHaveClass('text-isk-pos');
    expect(cheap).toHaveTextContent('120');
    expect(cheap).toHaveTextContent('12.0% below the buy price');

    const dear = savingCell('Dear');
    expect(dear).toHaveClass('text-isk-neg');
    expect(dear).toHaveTextContent('-300');
    expect(dear).toHaveTextContent('25.0% above the buy price');
  });

  it('shows unknown, untoned, with no buy price or an unpriceable plan', () => {
    renderCompare([
      priced('a', 'No price', 880, null),
      row({ planId: 'b', planName: 'Part priced', result: { ...RESULT, unpriceable: true } }),
    ]);

    for (const name of ['No price', 'Part priced']) {
      const cell = savingCell(name);
      expect(cell).toHaveTextContent('—');
      expect(cell.className).not.toMatch(/text-isk-/);
    }
  });

  it('sorts by the saving, unknown last both ways', async () => {
    renderCompare([
      priced('a', 'Loses', 1500, 1200),
      priced('b', 'Blank', 1, null),
      priced('c', 'Saves', 880, 1000),
    ]);
    const names = () => screen.getAllByRole('link').map((link) => link.textContent);
    const sort = screen.getByRole('button', { name: /^Saves vs buying/ });

    await userEvent.click(sort);
    expect(names()).toEqual(['Saves', 'Loses', 'Blank']);
    await userEvent.click(sort);
    expect(names()).toEqual(['Loses', 'Saves', 'Blank']);
  });

  it('explains the column on the phone matrix too', () => {
    viewport.desktop = false;
    renderCompare([priced('a', 'Cheap', 880, 1000)]);

    expect(screen.getByRole('button', { name: 'About Saves vs buying' })).toBeInTheDocument();
  });
});
