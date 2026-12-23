import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import type { CharacterPlanet } from '@/esi/endpoints';
import { ColoniesTab } from './ColoniesTab';
import {
  coloniesViewSeed,
  colonyRowSeed,
  restartStepSeed,
  SEED_NOW,
  seedHours,
} from './coloniesPageTestSeeds';
import { EMPTY_ROSTER, type Snapshot } from './coloniesSnapshot';
import type { ColonyRowModel } from './coloniesView';
import type { ColoniesModel } from './useColoniesModel';

const toggleStep = vi.fn();
const onClear = vi.fn();
const onRetry = vi.fn();

const STOPPED = colonyRowSeed({
  group: 'now',
  status: 'stopped',
  productTypeIds: [3645, 9832],
  leadProductTypeId: 9832,
  when: { kind: 'stopped', atMs: seedHours(-3), tone: 'danger' },
  todo: [restartStepSeed().part],
  worth: { kind: 'adds', perDay: 1_200_000 },
  steps: [restartStepSeed()],
});
const QUIET = colonyRowSeed({ key: '1:104', planetId: 104 });

const planetOf = (row: ColonyRowModel) =>
  ({
    planet_id: row.planetId,
    solar_system_id: row.systemId,
    planet_type: row.planetType,
    owner_id: 1,
    last_update: '2026-12-22T21:42:00Z',
    upgrade_level: 4,
    num_pins: 1,
  }) as CharacterPlanet;

function modelOf(rows: ColonyRowModel[], overrides: Partial<ColoniesModel> = {}): ColoniesModel {
  return {
    planetsResult: { data: rows.map(planetOf), fromCache: false },
    details: new Map(),
    roster: EMPTY_ROSTER,
    pi: { raw: [{ typeID: 2268, name: 'Aqueous Liquids', planetTypes: ['temperate'] }] },
    activeCharacterName: 'Kestrel Vane',
    planetNames: new Map([
      [101, 'Tanoo I'],
      [104, 'Tanoo IV'],
    ]),
    pinTypeNames: new Map(),
    productNames: new Map([
      [2268, 'Aqueous Liquids'],
      [3645, 'Water'],
      [9832, 'Coolant'],
    ]),
    planAdvice: { pricesFailed: false, adviceFailed: false, failed: false },
    advice: { colonies: [] },
    nowMs: SEED_NOW,
    planets: rows.map(planetOf),
    ownRows: rows,
    altGroups: [],
    includeAlts: false,
    view: coloniesViewSeed(rows),
    toggleStep,
    setSupplyDays: vi.fn(),
    toggleSupplyColony: vi.fn(),
    runningExtractorCharacterIds: [],
    ...overrides,
  } as unknown as ColoniesModel;
}

const READ = {
  planetsResult: { data: [], fromCache: false },
  planetsNeedsReauth: false,
  planetsFetchFailed: false,
} as unknown as Snapshot;

function Where() {
  return <output data-testid="where">{useLocation().search}</output>;
}

function show(
  model: ColoniesModel,
  {
    snapshot = READ,
    linked = null,
    search = '',
  }: { snapshot?: Snapshot | null; linked?: number | null; search?: string } = {}
) {
  return render(
    <MemoryRouter initialEntries={[`/planetary-industry/colonies${search}`]}>
      <ColoniesTab
        characterId={1}
        snapshot={snapshot}
        allCharacters={false}
        model={model}
        loading={false}
        error={null}
        linkedColonyId={linked}
        onClearLinkedColony={onClear}
        onRetry={onRetry}
      />
      <Where />
    </MemoryRouter>
  );
}

const rowButton = (name: RegExp) => screen.getByRole('button', { name });

beforeEach(() => vi.clearAllMocks());

describe('ColoniesTab', () => {
  it('sorts colonies under their groups, and names each row by its status and job', () => {
    show(modelOf([STOPPED, QUIET]));
    expect(screen.getByRole('heading', { name: '1 colony needs you now' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Do now/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Running/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Quick wins/ })).toBeNull();
    expect(
      rowButton(
        /^Tanoo I Water, Coolant Stopped 3 h ago · Tue 19:42 Restart the extractor \+1\.2M\/day$/
      )
    ).toHaveAttribute('aria-expanded', 'false');
    expect(rowButton(/^Tanoo IV Water Restart in 40 h · Thu 14:42$/)).toBeInTheDocument();
  });

  it('opens one row at a time, with steps to tick and links to Plan and Map', async () => {
    const user = userEvent.setup();
    show(modelOf([STOPPED, QUIET]));
    await user.click(rowButton(/^Tanoo I /));
    await user.click(
      screen.getByRole('checkbox', { name: /Restart the Aqueous Liquids extractor/ })
    );
    expect(toggleStep).toHaveBeenCalledWith(STOPPED.steps[0]);
    expect(screen.getByRole('link', { name: 'What else could it make?' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/planetary-industry\/plan#.+/)
    );
    expect(screen.getByRole('link', { name: 'How is it made?' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/planetary-industry\/map\?.*product=9832/)
    );
    await user.click(rowButton(/^Tanoo IV /));
    expect(rowButton(/^Tanoo I /)).toHaveAttribute('aria-expanded', 'false');
    expect(rowButton(/^Tanoo IV /)).toHaveAttribute('aria-expanded', 'true');
  });

  it('keeps the jobs and hides every figure when prices are down', () => {
    const row = { ...STOPPED, worth: null, steps: [restartStepSeed({ worth: null })] };
    const { container } = show(
      modelOf([row], {
        planAdvice: { pricesFailed: true, adviceFailed: false, failed: false } as never,
        view: coloniesViewSeed([row], {
          priced: false,
          isk: { ...coloniesViewSeed([]).isk, todayPerDay: null, withListedPerDay: null },
        }),
      })
    );
    expect(screen.getByText('Prices unavailable right now')).toBeInTheDocument();
    expect(rowButton(/Restart the extractor/)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/\/day/);
  });

  it('says so when the advice failed, and keeps the rows', () => {
    show(
      modelOf([QUIET], {
        planAdvice: { pricesFailed: false, adviceFailed: true, failed: false } as never,
      })
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(rowButton(/^Tanoo IV /)).toBeInTheDocument();
  });

  it('opens and focuses a linked colony, and clears the link on close', async () => {
    const user = userEvent.setup();
    show(modelOf([STOPPED, QUIET]), { linked: 104 });
    const button = rowButton(/^Tanoo IV /);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(button).toHaveFocus();
    await user.click(button);
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('opens a highlighted colony', () => {
    show(modelOf([STOPPED, QUIET]), { search: '?highlight=104' });
    expect(rowButton(/^Tanoo IV /)).toHaveAttribute('aria-expanded', 'true');
    expect(rowButton(/^Tanoo I /)).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens richness from an old planet link and drops the link on close', async () => {
    const user = userEvent.setup();
    show(modelOf([STOPPED]), { search: '?planet=101' });
    const panel = await screen.findByRole('dialog', { name: 'What is rich on Tanoo I?' });
    await user.click(within(panel).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('where')).toBeEmptyDOMElement();
  });

  it('tells no colonies apart from colonies that could not be read', async () => {
    const user = userEvent.setup();
    const { unmount } = show(modelOf([]));
    expect(screen.getByRole('link', { name: 'Find the best thing to build' })).toHaveAttribute(
      'href',
      '/planetary-industry/plan'
    );
    unmount();
    show(modelOf([]), { snapshot: { ...READ, planetsResult: null, planetsFetchFailed: true } });
    expect(screen.queryByText('No colonies yet')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
