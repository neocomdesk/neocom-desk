import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import type { CharacterPlanet, CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { HOUR_MS } from '@/lib/age';
import { buildPlanAdvice } from '../planAdviceModel';
import { usePlannedFactories, type FactoryOffer } from '../plannedFactory';
import { buildMapGraph } from './mapModel';
import { adviceInput, pi } from './mapFixtures.testutil';
import type { MapAdviceReady, MapAdviceState } from './useMapAdvice';

let state: MapAdviceState = { status: 'loading' };
vi.mock('./useMapAdvice', () => ({ useMapAdvice: () => state }));

let offers: FactoryOffer[] = [];
vi.mock('../plannedFactory', async (actual) => ({
  ...(await actual<typeof import('../plannedFactory')>()),
  factoryOffers: () => offers,
}));

const menus = new Set<string>();
vi.mock('@/features/market/ItemContextMenu', () => ({
  ItemContextMenu: ({ itemName, children }: { itemName: string; children: React.ReactNode }) => {
    menus.add(itemName);
    return children;
  },
}));

const { PiMapTab } = await import('./PiMapTab');

const graph = buildMapGraph(pi);
const idOf = (name: string) => [...graph.byId.values()].find((p) => p.name === name)!.typeId;
const COOLANT = idOf('Coolant');
const WATER = idOf('Water');
const ELECTROLYTES = idOf('Electrolytes');
const NOW = Date.parse('2026-10-01T00:00:00Z');

const extractor = (pinId: number, product: string, hoursLeft: number): PlanetPin => ({
  pin_id: pinId,
  type_id: 2848,
  latitude: 0,
  longitude: 0,
  install_time: new Date(NOW - 2 * HOUR_MS).toISOString(),
  expiry_time: new Date(NOW + hoursLeft * HOUR_MS).toISOString(),
  extractor_details: {
    heads: [{ head_id: 0, latitude: 0, longitude: 0 }],
    product_type_id: idOf(product),
    qty_per_cycle: 6_000,
    cycle_time: 3600,
  },
});

const factory = (pinId: number, typeId: number): PlanetPin => ({
  pin_id: pinId,
  type_id: 2474,
  latitude: 0,
  longitude: 0,
  schematic_id: pi.schematics[String(typeId)].schematicId,
});

const planet = (planetId: number, type: PlanetType): CharacterPlanet => ({
  solar_system_id: 30000142,
  planet_id: planetId,
  planet_type: type,
  owner_id: 1,
  last_update: '2026-09-30T00:00:00Z',
  upgrade_level: 4,
  num_pins: 4,
});

const detail = (pins: PlanetPin[]): CharacterPlanetDetail => ({ pins, links: [], routes: [] });

let base: MapAdviceReady;

beforeAll(() => {
  const input = adviceInput('lean');
  base = {
    status: 'ready',
    characterId: 9,
    graph,
    advice: buildPlanAdvice(input),
    input,
    snapshot: {
      ...input.snapshot,
      colonies: [planet(1, 'storm'), planet(2, 'gas')],
      details: new Map([
        [
          1,
          detail([
            extractor(1, 'Aqueous Liquids', -5),
            factory(2, WATER),
            factory(3, COOLANT),
            extractor(6, 'Noble Gas', 40),
          ]),
        ],
        [2, detail([extractor(4, 'Ionic Solutions', 40), factory(5, ELECTROLYTES)])],
      ]),
      planetNames: new Map([
        [1, 'Tanoo I'],
        [2, 'Tanoo V'],
      ]),
      systemNames: new Map(),
    } as unknown as MapAdviceReady['snapshot'],
    esiFailed: null,
    pricesFailed: false,
    chainOf: () => null,
    pi,
  };
});

beforeEach(async () => {
  offers = [];
  await usePlannedFactories.getState().setValue([]);
});

const ready = (over: Partial<MapAdviceReady> = {}): MapAdviceState => {
  const snapshot = over.snapshot ?? base.snapshot;
  return { ...base, ...over, snapshot, input: { ...base.input, snapshot } };
};
const noColonies = () =>
  ready({ snapshot: { ...base.snapshot, colonies: [], details: new Map() } });

function Path() {
  const location = useLocation();
  return <output data-testid="path">{`${location.pathname}${location.search}`}</output>;
}
const path = () => screen.getByTestId('path').textContent;

const show = (search = '') =>
  render(
    <MemoryRouter initialEntries={[`/planetary-industry/map${search}`]}>
      <PiMapTab characterId={9} />
      <Path />
    </MemoryRouter>
  );

const list = () => within(screen.getByTestId('pi-map-list'));
const diagram = () => within(screen.getByTestId('pi-chain-diagram'));
const goal = `?product=9832&goals=9832%3A240`;
const offer: FactoryOffer = {
  planetId: 1,
  productTypeId: 9832,
  existing: 1,
  factories: 1,
  gainPerDay: 10,
  unitsPerDay: 120,
  inputs: [],
};

describe('PiMapTab product list', () => {
  it('lists what my planets can make, with made marks in the accessible name', () => {
    state = ready();
    show();
    expect(screen.getByRole('combobox', { name: 'Show what can be made on' })).toHaveValue('mine');
    expect(
      list().getByRole('button', { name: /^Coolant.*You make this on Tanoo I/ })
    ).toBeInTheDocument();
    expect(list().getByRole('button', { name: /^Water.*stopped/ })).toBeInTheDocument();
    expect(list().queryByRole('button', { name: /^Biofuels/ })).not.toBeInTheDocument();
    expect(menus).toContain('Coolant');
  });

  it('searches and filters', async () => {
    state = ready();
    show();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'any');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find a product' }), 'biofu');
    expect(list().getAllByRole('button')).toHaveLength(1);
    await userEvent.type(screen.getByRole('searchbox'), 'zzz');
    expect(list().getByText('No product matches.')).toBeInTheDocument();
  });

  it('selects a row into ?product=, keeping the goals', async () => {
    state = ready();
    show('?goals=9832%3A240');
    await userEvent.click(list().getByRole('button', { name: /^Electrolytes/ }));
    expect(path()).toContain(`product=${ELECTROLYTES}`);
    expect(path()).toContain('goals=9832%3A240');
    expect(screen.getByRole('heading', { level: 3, name: 'Electrolytes' })).toBeInTheDocument();
    expect(list().getByRole('button', { name: /^Electrolytes/ })).toHaveAttribute(
      'aria-current',
      'true'
    );
  });
});

describe('PiMapTab links', () => {
  it('drops a ?product= that names nothing, keeping the rest', () => {
    state = ready();
    show('?q=find-best&product=999999999');
    expect(path()).toBe('/planetary-industry/map?q=find-best');
  });
});

describe('PiMapTab selected product', () => {
  it('draws the chain with have against need, stopped marks and the recipe', () => {
    state = ready();
    show(goal);
    expect(screen.getByText('Made on Tanoo I · Electrolytes from Tanoo V')).toBeInTheDocument();
    expect(diagram().getByText('120 of 240 a day')).toBeInTheDocument();
    expect(diagram().getAllByText('stopped now').length).toBeGreaterThan(0);
    expect(screen.getByText('40 Electrolytes + 40 Water → 5 Coolant · 60 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Plan this product' })).toHaveAttribute(
      'href',
      '/planetary-industry/plan?goals=9832%3A240&type=9832'
    );
  });

  it('selects a chain item and a product it is used in', async () => {
    state = ready();
    show(goal);
    await userEvent.click(diagram().getByRole('button', { name: /^Water/ }));
    expect(path()).toContain(`product=${WATER}`);
    await userEvent.click(screen.getByRole('button', { name: 'Coolant' }));
    expect(path()).toContain(`product=${COOLANT}`);
  });

  it('says "at least" when a colony could not be read', () => {
    state = ready({
      snapshot: {
        ...base.snapshot,
        colonies: [...base.snapshot.colonies, planet(3, 'lava')],
      },
    });
    show(goal);
    expect(diagram().getByText('at least 120 of 240 a day')).toBeInTheDocument();
    expect(screen.getByText(/^Up to 120 a day short/)).toBeInTheDocument();
  });

  it('offers the extra factory and ticks the shared planned factory', async () => {
    state = ready();
    offers = [offer];
    show(goal);
    const box = screen.getByRole('checkbox', {
      name: /120 a day short · Second Coolant factory on Tanoo I: up to \+120/,
    });
    await userEvent.click(box);
    expect(usePlannedFactories.getState().value).toEqual(['9:1:9832:1']);
    await waitFor(() => expect(screen.queryByText(/a day short/)).not.toBeInTheDocument());
    expect(screen.getByRole('checkbox', { name: /Second Coolant factory/ })).toBeChecked();
  });
});

describe('PiMapTab offer while stopped', () => {
  const stopped = () =>
    ready({
      snapshot: {
        ...base.snapshot,
        details: new Map([
          ...base.snapshot.details,
          [
            1,
            detail([
              {
                ...extractor(1, 'Aqueous Liquids', -5),
                install_time: new Date(NOW - 29 * HOUR_MS).toISOString(),
              },
              factory(2, WATER),
              factory(3, COOLANT),
            ]),
          ],
        ]),
      },
    });

  it('offers no factory when a restart alone meets the goal', () => {
    state = stopped();
    offers = [offer];
    show('?product=9832&goals=9832%3A120');
    expect(screen.getByText(/120 a day short/)).toBeInTheDocument();
    expect(screen.getByText(/counted as 0/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('offers only what a restart would still leave short', () => {
    state = stopped();
    offers = [offer];
    show(goal);
    expect(screen.getByRole('checkbox', { name: /up to \+120/ })).toBeInTheDocument();
  });
});

describe('PiMapTab whole map', () => {
  it('shows five columns and opens a product from it', async () => {
    state = ready();
    show();
    await userEvent.click(screen.getByRole('button', { name: 'Whole map' }));
    expect(screen.getByRole('heading', { name: 'Every product' })).toBeInTheDocument();
    for (const name of ['Raw (P0)', 'Processed (P1)', 'Advanced (P4)']) {
      expect(screen.getByRole('heading', { name: new RegExp(name.replace(/[()]/g, '\\$&')) }));
    }
    const biofuels = screen.getByRole('button', { name: /^Biofuels/ });
    const before = screen.getByText(/Highlighted:/).textContent;
    await userEvent.hover(biofuels);
    expect(screen.getByText(/Highlighted: what Biofuels is made from/)).toBeInTheDocument();
    await userEvent.unhover(biofuels);
    await userEvent.hover(screen.getByRole('heading', { name: 'Every product' }));
    expect(screen.getByText(/Highlighted:/)).toHaveTextContent(before!);
    await userEvent.click(biofuels);
    expect(screen.getByRole('heading', { level: 3, name: 'Biofuels' })).toHaveFocus();
  });
});

describe('PiMapTab states', () => {
  it('shows everything without colonies, with no made marks', () => {
    state = noColonies();
    show('?product=9832');
    expect(screen.getByRole('combobox')).toHaveValue('any');
    expect(screen.queryByText('You make this now')).not.toBeInTheDocument();
    expect(screen.getByText('One Gas or Storm planet')).toBeInTheDocument();
  });

  it('hides ISK and says so when prices could not be read', () => {
    state = ready({ pricesFailed: true });
    show();
    expect(screen.getByText('Prices unavailable right now')).toBeInTheDocument();
    expect(screen.queryByText('ISK/day, one planet')).not.toBeInTheDocument();
  });

  it('keeps the page and offers Retry when ESI did not answer', () => {
    state = ready({ esiFailed: { retry: () => {}, retrying: false } });
    show();
    expect(screen.getByRole('alert')).toHaveTextContent(/ESI didn't answer/);
    expect(screen.getByTestId('pi-map-list')).toBeInTheDocument();
  });

  it('shows the loading and failed states', () => {
    state = { status: 'loading' };
    const { unmount } = show();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    unmount();
    state = { status: 'failed' };
    show();
    expect(screen.queryByTestId('pi-map-list')).not.toBeInTheDocument();
  });

  it('sends an old ?planet= link to Colonies', () => {
    state = ready();
    show('?planet=1');
    expect(path()).toBe('/planetary-industry/colonies?planet=1');
  });
});
