// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { WarfareDoc } from '@/engine/factionWarfare/warfareDoc';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import type { MapSystem, StarMapModel } from '@/engine/starMap/model';
import type { StarMapProps } from '../starMap/StarMap';
import { FactionWarfareTab } from './FactionWarfareTab';
import { resetWarfareCache } from './warfareData';

const state = vi.hoisted(() => ({
  wars: vi.fn(),
  doc: vi.fn(),
  model: null as unknown,
  map: null as unknown,
}));

vi.mock('../starMap/fwData', () => ({ loadFwSystems: () => state.wars() }));
vi.mock('./warfareData', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./warfareData')>()),
  loadWarfareDoc: () => state.doc(),
}));
vi.mock('../starMap/useStarMapModel', () => ({
  useStarMapModel: () => ({ status: 'ready', data: state.model, retry: vi.fn() }),
}));
vi.mock('../starMap/StarMap', () => ({
  StarMap: (props: StarMapProps) => {
    state.map = props;
    return <div data-testid="map" />;
  },
}));

const COUNT = 14;

function chain(): StarMapModel {
  const systems: MapSystem[] = Array.from({ length: COUNT }, (_, i) => ({
    id: i + 1,
    name: `System ${i + 1}`,
    x: i * 100,
    y: (i % 3) * 100,
    security: 0.3,
    regionId: 10,
    constellationId: 1,
  }));
  const byId = new Map(systems.map((s) => [s.id, s]));
  return {
    size: 2000,
    systems,
    byId,
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    edges: systems.slice(1).map((b, i) => ({ a: systems[i]!, b, kind: 'inner' as const })),
    neighbours: new Map(
      systems.map((s) => [s.id, [s.id - 1, s.id + 1].filter((id) => byId.has(id))])
    ),
    regions: [{ id: 10, name: 'Metropolis', x: 0, y: 0 }],
    regionName: () => 'Metropolis',
    regionFactionId: () => undefined,
    constellationName: () => '',
  };
}

const wars = (): Map<number, FwSystemState> =>
  new Map(
    Array.from({ length: COUNT }, (_, i) => [
      i + 1,
      { faction: i < 9 ? 'amarr' : 'minmatar', contested: (i + 1) * 5, vulnerable: false },
    ])
  );

const doc = (over: Partial<WarfareDoc> = {}): WarfareDoc => ({
  updatedAt: Date.now(),
  changes: new Map<number, number | 'captured'>([
    [14, 8.8],
    [13, 'captured'],
  ]),
  days: [
    { date: '2026-12-01', held: new Map([[500003, 7]]) },
    { date: '2026-12-02', held: new Map([[500003, 9]]) },
  ],
  insurgencies: {
    updatedAt: Date.now(),
    active: [
      {
        pirateFactionId: 500010,
        baseSystemId: 2,
        corruptionNeeded: 12,
        suppressionNeeded: 5,
        systems: [
          {
            id: 1,
            corruption: 5,
            corruptionPercent: 100,
            suppression: 1,
            suppressionPercent: 10,
          },
          { id: 2, corruption: 2, corruptionPercent: 40, suppression: 0, suppressionPercent: 0 },
        ],
      },
    ],
  },
  ...over,
});

function Where() {
  return <p data-testid="search">{useLocation().search}</p>;
}

function open(search = '') {
  render(
    <MemoryRouter initialEntries={[`/travel/faction-warfare${search}`]}>
      <FactionWarfareTab tabBar={null} tabsId="t" />
      <Where />
    </MemoryRouter>
  );
}

describe('FactionWarfareTab', () => {
  beforeEach(() => {
    resetWarfareCache();
    state.model = chain();
    state.map = null;
    state.wars.mockResolvedValue({ values: wars(), fetchedAt: new Date() });
    state.doc.mockResolvedValue(doc());
  });

  it('opens on Amarr against Minmatar with the most contested system first', async () => {
    open();
    const table = await screen.findByRole('table', { name: 'Closest to capture' });
    expect(screen.getByRole('button', { name: /Amarr.*9.*Minmatar.*5/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(10);
    expect(rows[0]).toHaveTextContent(/System 14.*Minmatar.*70%.*8\.8/);
    expect(rows[1]).toHaveTextContent('Captured');
    expect(screen.getByText('+2 since Dec 1')).toBeInTheDocument();
  });

  it('shows every system on request', async () => {
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Show all (14)' }));
    expect(screen.getAllByRole('row')).toHaveLength(COUNT + 1);
  });

  it('breaks the history line at a day that is missing', async () => {
    const held = (date: string) => ({ date, held: new Map([[500003, 7]]) });
    state.doc.mockResolvedValue(
      doc({ days: ['2026-12-01', '2026-12-02', '2026-12-04'].map(held) })
    );
    open();
    const chart = await screen.findByRole('img', { name: /since Dec 1/ });
    expect(chart.querySelector('path')!.getAttribute('d')).toBe(
      'M0,50 H250 L250,50 H500 M750,50 H1000'
    );
  });

  it('leaves the change column out until a day is saved', async () => {
    state.doc.mockResolvedValue(doc({ changes: null, days: doc().days.slice(0, 1) }));
    open();
    await screen.findByText('History starts Dec 1');
    expect(screen.queryByRole('columnheader', { name: /24h/ })).toBeNull();
  });

  it('dates the insurgencies when they are old and a warzone is open', async () => {
    const old = Date.now() - 3 * 3_600_000;
    state.doc.mockResolvedValue(doc({ insurgencies: { ...doc().insurgencies!, updatedAt: old } }));
    open();
    const group = await screen.findByRole('region', { name: 'Insurgencies' });
    expect(await within(group).findByText(/h ago$/)).toBeInTheDocument();
  });

  it('still shows the war when the saved data fails', async () => {
    state.doc.mockRejectedValue(new Error('down'));
    open();
    expect(await screen.findByRole('table')).toBeInTheDocument();
    expect(await screen.findByText("Couldn't load the history")).toBeInTheDocument();
    expect(screen.getAllByText("Couldn't load")).toHaveLength(2);
  });

  it('switches to an insurgency by its card and drops the picked system', async () => {
    open('?system=14');
    await screen.findByRole('table');
    await userEvent.click(await screen.findByRole('button', { name: /Guristas.*1\s*of 12/ }));
    const table = await screen.findByRole('table', { name: 'Systems in the insurgency' });
    expect(within(table).getAllByRole('row')[2]).toHaveTextContent(/System 2.*Base.*Level 2/);
    expect(screen.getByTestId('search')).toHaveTextContent('?war=guristas');
    expect(screen.getByTestId('search')).not.toHaveTextContent('system');
  });

  it('says when a pirate faction has no insurgency', async () => {
    open('?war=angel');
    expect(
      await screen.findAllByText('Angel Cartel has no insurgency running right now.')
    ).not.toHaveLength(0);
  });

  it('offers a retry when the insurgencies are missing', async () => {
    state.doc.mockResolvedValue(doc({ insurgencies: null }));
    open('?war=guristas');
    expect(await screen.findByText("Couldn't load the insurgencies")).toBeInTheDocument();
  });

  it('drops 24 hour changes that are too old to be true', async () => {
    state.doc.mockResolvedValue(doc({ updatedAt: Date.now() - 2 * 3_600_000 }));
    open();
    await screen.findByText('+2 since Dec 1');
    expect(screen.queryByRole('columnheader', { name: /24h/ })).toBeNull();
  });

  it.each([
    ['', 'wars'],
    ['?war=guristas', 'insurgencies'],
  ])('warns when the figures are hours old (%s)', async (search) => {
    const old = Date.now() - 3 * 3_600_000;
    state.wars.mockResolvedValue({ values: wars(), fetchedAt: new Date(old) });
    state.doc.mockResolvedValue(doc({ insurgencies: { ...doc().insurgencies!, updatedAt: old } }));
    open(search);
    expect(await screen.findByText(/showing cached data/i)).toBeInTheDocument();
  });

  it('adds a linked system that ranks below the shown rows', async () => {
    open('?system=1');
    const rows = within(await screen.findByRole('table'))
      .getAllByRole('row')
      .slice(1);
    expect(rows).toHaveLength(11);
    expect(rows[10]).toHaveTextContent('System 1');
  });

  it('marks the linked system in the list and on the map, and clears it again', async () => {
    open('?system=14');
    await screen.findByRole('table');
    const map = () => state.map as StarMapProps;
    expect(map().selectedId).toBe(14);
    map().onSelect(null);
    await vi.waitFor(() => expect(map().selectedId).toBeNull());
  });
});
