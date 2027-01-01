import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { DEFAULT_TRADE_HUB } from '@/market/hubs';

const phone = vi.hoisted(() => ({ value: false }));
vi.mock('@/lib/useIsPhone', () => ({ useIsPhone: () => phone.value }));
const prices = new Map<number, { sellMin: number | null; buyMax: number | null }>();
const stock = vi.hoisted(() => ({ units: 0, tritanium: 0 }));
vi.mock('@/sde/loadSde', () => ({
  loadReprocessing: async () => ({
    '28430': { portionSize: 100, materials: [{ typeID: 34, quantity: 400 }] },
    '28434': {
      portionSize: 1,
      materials: [
        { typeID: 16274, quantity: 400 },
        { typeID: 16275, quantity: 2 },
      ],
      specialisationSkillID: 18025,
    },
  }),
  loadCompressedOreTypeIds: async () => ({ '1230': 28430, '16262': 28434 }),
  loadTypes: async () => ({ '28430': { volume: 0.15 }, '34': { volume: 0.01 } }),
}));
const hubQuotes = vi.hoisted(() => ({ calls: 0 }));
vi.mock('@/market/prices', () => ({
  getHubPrices: async () => prices,
  getHubPricesWithStatus: async () => {
    hubQuotes.calls += 1;
    return { prices, unreachable: false, stale: false };
  },
}));
vi.mock('@/features/market/orderBook', () => ({
  ORDER_BOOK_TTL_MS: 300000,
  ORDER_BOOK_FANOUT_CONCURRENCY: 4,
  getOrderBook: async () => ({ orders: [], truncated: false, fetchedAt: Date.now() }),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () =>
    new Map([
      [28430, 'Compressed Veldspar'],
      [34, 'Tritanium'],
      [28434, 'Compressed Clear Icicle'],
      [16274, 'Helium Isotopes'],
      [16275, 'Strontium Clathrates'],
    ]),
}));
vi.mock('@/features/character/characterModifiers', () => ({
  loadCharacterModifiers: async () => ({ skills: skills.value, refiningImplantPct: 0 }),
}));
const skills = vi.hoisted(() => ({ value: {} as Record<number, number> }));
const depth = vi.hoisted(() => ({ value: new Map<number, unknown>() }));
vi.mock('../depthPriceLoader', () => ({ loadDepthPrices: async () => depth.value }));
vi.mock('../useDetectedOwnedStock', () => ({ useOwnedStockSnapshot: () => ({}) }));
vi.mock('@/features/market/HubMenu', () => ({
  OneOffHubField: ({ onChange }: { onChange: (id: string) => void }) => (
    <button type="button" onClick={() => onChange('amarr')}>
      switch hub
    </button>
  ),
}));
const detection = vi.hoisted(() => ({
  detectedStock: new Map(),
  detection: {
    scopedQuantityFor: (id: number) =>
      id === 28430 ? stock.units : id === 34 ? stock.tritanium : 0,
    locationLabelFor: () => 'Amarr VIII',
    incompleteCharacters: [] as string[],
  },
}));
vi.mock('../OwnedStockScopeControl', () => ({
  OwnedStockScopeControl: ({ action }: { action?: React.ReactNode }) => action,
}));
vi.mock('../usePlanOwnedStock', () => ({ usePlanStockDetection: () => detection }));

import { MineralSourcingDialog } from './MineralSourcingDialog';

const minerals: Record<number, number> = { 34: 1000 };
const onApplyHave = vi.fn();
const onSetHave = vi.fn();
const onUseHave = vi.fn();
const supplyRow = (name: string) =>
  within(screen.getByRole('table', { name: 'What you can supply' }))
    .getByRole('link', { name })
    .closest('tr')!;
const renderDialog = (
  needs: Record<number, number> = minerals,
  required = needs,
  have: Record<number, number> = {}
) =>
  render(
    <MemoryRouter>
      <MineralSourcingDialog
        open
        onClose={vi.fn()}
        hub={DEFAULT_TRADE_HUB}
        needs={needs}
        required={required}
        plan={{}}
        corpOwnedStock={{ available: false } as never}
        haveFor={(id) => have[id]}
        onApplyHave={onApplyHave}
        onSetHave={onSetHave}
        onScopeChange={vi.fn()}
        onUseHave={onUseHave}
        onClearHave={vi.fn()}
      />
    </MemoryRouter>
  );

beforeEach(() => {
  hubQuotes.calls = 0;
  phone.value = false;
  stock.units = 0;
  stock.tritanium = 0;
  skills.value = {};
  useActiveCharacter.setState({ activeCharacterId: null });
  onApplyHave.mockClear();
  depth.value = new Map();
  prices.clear();
  prices.set(28430, { sellMin: 5, buyMax: 4 });
  prices.set(34, { sellMin: 6, buyMax: 5 });
  prices.set(28434, { sellMin: 1000, buyMax: 900 });
  prices.set(16274, { sellMin: 10, buyMax: 9 });
});

describe('MineralSourcingDialog', () => {
  it('prices the five hubs only when asked', async () => {
    renderDialog();
    const ask = await screen.findByRole('button', { name: 'Check prices' });
    await waitFor(() => expect(ask).toHaveProperty('disabled', false));
    expect(hubQuotes.calls).toBe(0);
    fireEvent.click(ask);
    expect(await screen.findByText('No hub has a complete quote.')).toBeTruthy();
    expect(hubQuotes.calls).toBe(5);
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(hubQuotes.calls).toBe(10));
    expect(screen.getByText('No hub has a complete quote.')).toBeTruthy();
  });

  it('lists the ore to buy when ore is cheaper', async () => {
    renderDialog();
    expect((await screen.findAllByText('Compressed Veldspar')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.getByText(/Nothing in this plan's stock locations/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy reprocess list' })).toBeNull();
  });

  it('selects minerals when they are cheaper and still copies a buy list', async () => {
    prices.set(34, { sellMin: 1, buyMax: 1 });
    renderDialog();
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.queryByText('Compressed Veldspar')).toBeNull();
    expect(supplyRow('Tritanium').textContent).toContain('1,000');
  });

  it('buys minerals when the hub lists fewer units of the ore than the route needs', async () => {
    depth.value = new Map([[28430, { need: 500, filled: 100, avg: 5, covered: false }]]);
    renderDialog();
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Compressed Veldspar')).toBeNull());
  });

  it('warns when the hub lists too few of a mineral being bought', async () => {
    prices.set(34, { sellMin: 1, buyMax: 1 });
    depth.value = new Map([[34, { need: 1000, filled: 10, listed: 10, avg: 1, covered: false }]]);
    renderDialog();
    expect(
      await screen.findByRole('img', { name: /lists 10 of the 1,000 needed, so 990 are missing/ })
    ).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Tritanium' })[0]).toBeTruthy();
  });

  it('buys compressed ice for ice products and names what is left over', async () => {
    renderDialog({ 16274: 1000 });
    expect(await screen.findByText('Compressed Clear Icicle')).toBeTruthy();
    expect(supplyRow('Helium Isotopes').textContent).toContain('1,000');
    expect(
      await screen.findByText('Also left over from this list: Strontium Clathrates 5.')
    ).toBeTruthy();
  });

  it('needs less ice with Ice Processing trained', async () => {
    skills.value = { 18025: 5 };
    useActiveCharacter.setState({ activeCharacterId: 1 });
    renderDialog({ 16274: 1080 });
    expect(
      await screen.findByText('Also left over from this list: Strontium Clathrates 5.')
    ).toBeTruthy();
  });

  it('says when ice products are cheaper bought direct', async () => {
    prices.set(16274, { sellMin: 1, buyMax: 1 });
    renderDialog({ 16274: 1000 });
    expect(await screen.findByText(/^Buying direct is cheaper by/)).toBeTruthy();
  });

  it('keeps compressed ore and buys the ice products direct when only the ice costs more', async () => {
    prices.set(16274, { sellMin: 1, buyMax: 1 });
    renderDialog({ ...minerals, 16274: 1000 });
    expect(await screen.findByText('Compressed Veldspar')).toBeTruthy();
    const buy = within(screen.getByRole('table', { name: 'Buy' }));
    expect(buy.getByText('Helium Isotopes').closest('tr')!.textContent).toContain('Direct');
    expect(screen.queryByText('Compressed Clear Icicle')).toBeNull();
  });

  it('tags the ice product topped up direct', async () => {
    prices.set(16275, { sellMin: 50, buyMax: 40 });
    renderDialog({ 16274: 1000, 16275: 100 });
    const buy = within(await screen.findByRole('table', { name: 'Buy' }));
    expect(
      buy.getByRole('link', { name: 'Strontium Clathrates' }).closest('tr')!.textContent
    ).toContain('Direct95');
  });

  it('shows a material Have covers in full beside the ones still to buy', async () => {
    renderDialog(minerals, { 34: 1500, 16274: 600 });
    await screen.findByText('Compressed Veldspar');
    expect(supplyRow('Helium Isotopes').textContent).toContain('Covered');
    expect(supplyRow('Tritanium').textContent).toMatch(/^Tritanium1,500.*500/);
  });

  it('leaves ore worth more sold unticked until the pilot ticks it', async () => {
    stock.units = 1000;
    prices.set(28430, { sellMin: 50, buyMax: 40 });
    renderDialog();
    expect(await screen.findByRole('button', { name: /1 better sold/ })).toBeTruthy();
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole('button', { name: 'Copy reprocess list' })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(await screen.findByRole('button', { name: 'Copy reprocess list' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /^Selling saves/ })).toBeTruthy();
  });

  it('leaves owned ore unmarked when reprocessing it is worth more', async () => {
    stock.units = 1000;
    renderDialog();
    await screen.findByRole('button', { name: 'Copy reprocess list' });
    expect(screen.queryByRole('img', { name: /^Selling saves/ })).toBeNull();
  });

  it('keeps the hub picker while another hub is being priced', async () => {
    renderDialog();
    await screen.findByRole('button', { name: 'Copy buy list' });
    fireEvent.click(screen.getByRole('button', { name: 'switch hub' }));
    expect(screen.getByRole('button', { name: 'switch hub' })).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
  });

  it('compares hubs on a phone by cost, then by volume and age', async () => {
    phone.value = true;
    renderDialog();
    const ask = await screen.findByRole('button', { name: 'Check prices' });
    await waitFor(() => expect(ask).toHaveProperty('disabled', false));
    fireEvent.click(ask);
    const table = await screen.findByRole('table', { name: 'Compare hubs' });
    expect(table.textContent).toContain('Before freight');
    expect(table.textContent).not.toContain('Data age');
    fireEvent.click(screen.getByRole('button', { name: 'Volume & age' }));
    expect(screen.getByRole('table', { name: 'Compare hubs' }).textContent).toContain('Data age');
  });

  it('picks what to buy from select boxes and lists supply as a table on a phone', async () => {
    phone.value = true;
    renderDialog();
    const supply = await screen.findByRole('table', { name: 'What you can supply' });
    expect(supply.textContent).toContain('From your ore');
    for (const name of ['Buy the rest as', 'Optimise for']) {
      expect(screen.getByRole('combobox', { name })).toBeTruthy();
    }
    fireEvent.click(screen.getByText('Compressed Veldspar').closest('tr')!);
    expect(screen.getAllByText('Tritanium').length).toBeGreaterThan(1);
  });

  it('reprocesses owned ore first, and buys it all again when unticked', async () => {
    stock.units = 1000;
    renderDialog();
    expect(await screen.findByText('What you own covers everything. Nothing to buy.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy reprocess list' })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox'));
    expect(await screen.findByRole('button', { name: 'Copy buy list' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy reprocess list' })).toBeNull();
  });

  it('moves ore that is not needed behind a toggle and brings it back when ticked', async () => {
    stock.units = 1000;
    renderDialog();
    await screen.findByRole('button', { name: 'Copy reprocess list' });
    expect(screen.queryByText(/owned, not needed/)).toBeNull();
    fireEvent.click(screen.getByRole('checkbox'));
    const toggle = await screen.findByRole('button', { name: /1 owned, not needed/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    fireEvent.click(await screen.findByRole('checkbox'));
    expect(await screen.findByRole('button', { name: 'Copy reprocess list' })).toBeTruthy();
    expect(screen.queryByText(/owned, not needed/)).toBeNull();
  });

  it('sets how much of a material the pilot supplies', async () => {
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: /Edit Have for Tritanium/ }));
    const input = screen.getByRole('textbox', { name: /Tritanium/ });
    fireEvent.change(input, { target: { value: '250' } });
    fireEvent.blur(input);
    expect(onSetHave).toHaveBeenCalledWith(34, 250);
  });

  it.each([
    [600, '200'],
    [1000, null],
  ])('reprocesses only what %i Have leaves short', async (have, used) => {
    stock.units = 1000;
    renderDialog(have < 1000 ? { 34: 1000 - have } : {}, minerals, { 34: have });
    await screen.findByRole('table', { name: 'What you can supply' });
    if (used) expect(screen.getByRole('checkbox').closest('tr')!.textContent).toContain(used);
    else expect(screen.queryByRole('button', { name: 'Copy reprocess list' })).toBeNull();
  });

  it('shows what is in assets and uses all of it up to the need', async () => {
    stock.tritanium = 5000;
    renderDialog();
    await screen.findByRole('table', { name: 'What you can supply' });
    expect(supplyRow('Tritanium').textContent).toContain('5,000');
    fireEvent.click(screen.getByRole('button', { name: 'Use all' }));
    expect(onUseHave).toHaveBeenCalledWith([{ typeID: 34, from: undefined, to: 1000 }]);
  });

  it('writes what owned ore gives into Have', async () => {
    stock.units = 100;
    renderDialog();
    fireEvent.click(await screen.findByRole('button', { name: 'Count ore minerals as Have' }));
    const [changes] = onApplyHave.mock.calls[0]!;
    expect(changes).toMatchObject([{ typeID: 34 }]);
    expect(changes[0].to).toBeGreaterThan(0);
  });
});
