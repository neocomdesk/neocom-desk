import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';

vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => {
    return {
      '22548': { name: 'Mackinaw', groupID: 543 },
      '28606': { name: 'Orca', groupID: 941 },
      '2175': { name: 'Infiltrator II', groupID: 100 },
      '1': { name: 'Cenotaph', groupID: 419 },
      '2': { name: 'Bustard', groupID: 380 },
      '3': { name: 'Rapier', groupID: 833 },
      '4': { name: 'Catalyst', groupID: 420 },
      '5': { name: 'Iteron V', groupID: 28 },
    };
  },
  loadGroupCategories: async () => ({
    '543': 6,
    '941': 6,
    '100': 18,
    '419': 6,
    '380': 6,
    '833': 6,
    '420': 6,
    '28': 6,
  }),
  loadShipMass: async () => ({
    '1': ['Cenotaph', 419, 13_000_000],
    '3': ['Rapier', 833, 11_000_000],
    '4': ['Catalyst', 420, 1_500_000],
  }),
}));

vi.mock('@/market/prices', () => ({
  getHubPrices: async (_hub: unknown, ids: number[]) =>
    new Map(
      ids.filter((id) => id !== 28606).map((id) => [id, { sellMin: 100_000_000, buyMax: null }])
    ),
}));

import { FleetBoard } from './FleetBoard';
import { AllShips } from './report/AllShips';
import { loadShipData, type ShipData } from './report/shipData';

const row = (typeId: number, distanceKm: number | null, name = ''): DscanRow => ({
  typeId,
  name,
  typeName: '',
  distanceKm,
});
const ROWS = [
  row(22548, 23, 'OR:E'),
  row(22548, 46, 'OR:E'),
  row(22548, 135),
  row(28606, 89),
  row(2175, 77),
  row(2175, 400),
];

afterEach(() => {
  cleanup();
});

let ships: ShipData;
beforeAll(async () => {
  ships = await loadShipData();
});

const board = (rows: DscanRow[], wormholeSpace = false) =>
  render(<FleetBoard rows={rows} ships={ships} wormholeSpace={wormholeSpace} />);

async function table(rows: DscanRow[], wormholeSpace = false) {
  render(
    <AllShips
      rows={rows}
      ships={ships}
      changes={null}
      wormholeSpace={wormholeSpace}
      nameOf={ships.nameOf}
      groupLabel={(id) => (id === 543 ? 'Exhumer' : `group ${id}`)}
      voice={undefined}
    />
  );
  await userEvent.click(screen.getByRole('button', { name: /^Everything on D-Scan/ }));
  return screen.getByRole('table', { name: 'Everything on D-Scan' });
}

describe('FleetBoard', () => {
  it('lists each hull with its group, shared name and distance range in one table', async () => {
    const list = await table(ROWS);
    expect(list.textContent).toContain('Mackinaw ×3');
    expect(list.textContent).toContain('Exhumer');
    expect(list.textContent).toContain('2 named OR:E');
    expect(list.textContent).toContain('23–135 km');
  });

  it('is one button, collapsed until pressed, that reveals the distance lanes', async () => {
    const user = userEvent.setup();
    board(ROWS);
    const bar = await screen.findByRole('button', { name: /Fleet by role/ });
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    expect(bar.textContent).toContain('Industrial');
    expect(bar.textContent).toContain('Drones and deployables');
    expect(screen.queryByText('Distance from you, by role (km)')).toBeNull();

    await user.click(bar);
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Distance from you, by role (km)')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Industrial: 4, nearest 23 km' })).toBeTruthy();

    await user.click(bar);
    expect(screen.queryByText('Distance from you, by role (km)')).toBeNull();
  });
});

describe('group sub-labels', () => {
  it('has a string for every group id the roles pin', async () => {
    const { default: en } = await import('@/i18n/locales/en.json');
    const labels = en.travel.pilot.dscan.group as Record<string, string>;
    const source = readFileSync('src/engine/pilotList/dscanRoles.ts', 'utf8');
    const pinned = [
      ...source.matchAll(/\b(?!NOT_A_FLEET)\w+_GROUPS\b[^=]*=\s*new Set\(\[([\d,\s]+)\]\)/g),
    ].flatMap((m) =>
      m[1]
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    );
    expect(pinned.length).toBeGreaterThan(20);
    expect(pinned.filter((id) => labels[id] === undefined)).toEqual([]);
  });
});

describe('the board cards', () => {
  it('prices hulls and never shows 0 for a hull with no price', async () => {
    board(ROWS);
    const worth = await screen.findByRole('region', { name: /Worth on the scan/ });
    expect(await within(worth).findAllByText('300M')).toHaveLength(2);
    expect(worth.textContent).toContain('1 × Orca');
    expect(worth.textContent).toContain('price unavailable');
    expect(worth.textContent).toContain('Total');
    expect(worth.textContent).toContain('1 ship has no price');
  });

  it("in wormhole space, names the hole each ship needs and the hulls' mass floor", async () => {
    const rows = [row(1, 10), row(3, 12), row(3, 14), row(4, 5), row(28606, 20), row(2175, 8)];
    board(rows, true);
    const worth = await screen.findByRole('region', { name: /Worth on the scan/ });
    await within(worth).findByText('Smallest hole each ship needs');
    expect(worth.textContent).toContain('Small 1 · Medium 3 · 1 not sized');
    expect(worth.textContent).toMatch(
      /Hulls weigh at least 36.500 t \(no fittings, prop mods or cargo\)\./
    );
    expect(worth.textContent).toContain('1 ship left out of the total.');
    cleanup();
    expect((await table(rows, true)).textContent).toContain('Medium hole');
  });

  it('drops the mass line when no ship on scan has a baked mass', async () => {
    board([row(28606, 20)], true);
    const worth = await screen.findByRole('region', { name: /Worth on the scan/ });
    await within(worth).findByText('1 not sized');
    expect(worth.textContent).not.toContain('Hulls weigh');
  });

  it('outside wormhole space, shows no hole sizes or mass', async () => {
    board([row(1, 10), row(3, 12)]);
    const worth = await screen.findByRole('region', { name: /Worth on the scan/ });
    await within(worth).findAllByText('100M');
    expect(worth.textContent).not.toContain('Smallest hole');
    expect(worth.textContent).not.toContain('Hulls weigh');
    expect(document.body.textContent).not.toContain('Medium hole');
  });
});
