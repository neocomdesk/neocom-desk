import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { configureClipboard } from '@/lib/clipboard';
import { SEED_NOW, supplyLineSeed, supplyRunSeed } from './coloniesPageTestSeeds';
import type { SupplyRun } from './supplyRunModel';
import { SupplyRunPanel } from './SupplyRunPanel';

const onDaysChange = vi.fn();
const onToggleColony = vi.fn();
const secondHost = {
  key: '1:102',
  characterId: 1,
  planetId: 102,
  included: true,
  fetchedAtMs: SEED_NOW,
};

function show(run: Partial<SupplyRun> = {}, unread: string[] = []) {
  return render(
    <SupplyRunPanel
      run={supplyRunSeed(run)}
      nowMs={SEED_NOW}
      names={{
        planet: (id) => `Planet ${id}`,
        type: () => 'Electrolytes',
        pilot: (id) => `Pilot ${id}`,
      }}
      unread={unread}
      inset={false}
      onDaysChange={onDaysChange}
      onToggleColony={onToggleColony}
    />
  );
}

afterEach(() => {
  configureClipboard(null);
  vi.clearAllMocks();
});

describe('SupplyRunPanel', () => {
  it('shows one move with no tick or total when a single colony is fed', () => {
    show();
    expect(screen.getByText('Planet 105 → Planet 101')).toBeInTheDocument();
    expect(screen.getByText('Move 960 Electrolytes')).toBeInTheDocument();
    expect(screen.getByText(/last 18 h.*Wed 16:42/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('names every planet that makes the input', () => {
    show({ rows: [supplyLineSeed({ sourcePlanetIds: [105, 106] })] });
    expect(screen.getByText('Planet 105 and Planet 106 → Planet 101')).toBeInTheDocument();
    expect(screen.getByText('Move 960 Electrolytes')).toBeInTheDocument();
  });

  it('copies the load and passes on the days picked', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    configureClipboard(write);
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: /Copy/ }));
    expect(write).toHaveBeenCalledWith(expect.stringContaining('Electrolytes'));
    expect(await screen.findByRole('status')).not.toBeEmptyDOMElement();
    await user.selectOptions(screen.getByRole('combobox'), '7');
    expect(onDaysChange).toHaveBeenCalledWith(7);
  });

  it('has one tick for each colony fed, on its first row', async () => {
    const user = userEvent.setup();
    show({
      hosts: [...supplyRunSeed().hosts, secondHost],
      rows: [
        supplyLineSeed(),
        supplyLineSeed({ key: 'b', typeId: 3645, sourcePlanetIds: [] }),
        supplyLineSeed({ key: 'c', hostKey: '1:102', hostPlanetId: 102 }),
      ],
    });
    const ticks = screen.getAllByRole('checkbox');
    expect(ticks).toHaveLength(2);
    await user.click(screen.getByRole('checkbox', { name: /Planet 102/ }));
    expect(onToggleColony).toHaveBeenCalledWith('1:102');
  });

  it('will not copy a list that misses a colony, and says why', async () => {
    const write = vi.fn();
    configureClipboard(write);
    const user = userEvent.setup();
    show({ missing: [secondHost], copyBlocked: 'missing-detail' }, ['Ilen Varro']);
    const copy = screen.getByRole('button', { name: /Copy/ });
    expect(copy).toHaveAttribute('aria-disabled', 'true');
    await user.click(copy);
    expect(write).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox', { name: /Planet 102/ })).toBeChecked();
    expect(screen.getByText(/Ilen Varro/)).toBeInTheDocument();
  });
});
