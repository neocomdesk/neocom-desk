import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import type { OwnedStockDetection } from './ownedStockDetection';
import { StockWhere } from './StockWhere';

vi.mock('@/features/character/stations', () => ({
  loadStationSystemId: async (id: number) => (id === 1 ? 100 : 200),
}));
vi.mock('@/features/character/structures', () => ({ loadStructureSystemId: async () => null }));
vi.mock('@/features/character/systemSecurity', () => ({
  loadSystemNameAndSecurity: async (id: number) => ({
    name: String(id),
    security: id === 100 ? 0.9 : 0.4,
  }),
}));
vi.mock('@/features/route/currentSystem', () => ({
  useCurrentSystem: () => ({ systemId: 100, loaded: true }),
  useJumpDistances: () => ({
    jumps: new Map([
      [100, 0],
      [200, 7],
    ]),
    jumpsStatus: 'ready',
  }),
  jumpsCellAt: (d: { jumps: Map<number, number> }, id: number) => ({
    kind: 'value',
    count: d.jumps.get(id) ?? null,
  }),
}));
vi.mock('@/features/route/jumpBasis', () => ({ useJumpBasis: () => ({}) }));

function placement(locationId: number, quantity: number): OwnedStockPlacement {
  return { characterId: 1, locationId, locationType: 'station', quantity };
}

function detectionOf(placements: OwnedStockPlacement[]): OwnedStockDetection {
  return {
    scopedQuantityFor: () => 0,
    scopedPlacementsFor: () => placements,
    lowerBound: false,
    incompleteCharacters: [],
    characterNameFor: () => 'Pilot',
    corporationNameFor: () => 'Corp',
    locationLabelFor: (p) => (p.locationId === 1 ? 'Jita IV' : 'Amarr VIII'),
  };
}

describe('StockWhere', () => {
  it('shows nothing when no placement is in scope', () => {
    const { container } = render(
      <StockWhere detection={detectionOf([])} typeID={34} materialName="Tritanium" />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('lists each place nearest first with its security and quantity', async () => {
    render(
      <StockWhere
        detection={detectionOf([placement(2, 50), placement(1, 400)])}
        typeID={34}
        materialName="Tritanium"
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Where Tritanium is held/ }));
    const rows = await screen.findAllByRole('row');
    const body = rows.slice(1);
    expect(within(body[0]).getByText('Jita IV')).toBeInTheDocument();
    expect(await within(body[0]).findByText('0.9')).toBeInTheDocument();
    expect(within(body[0]).getByText('400')).toBeInTheDocument();
    expect(within(body[1]).getByText('7')).toBeInTheDocument();
    expect(within(body[1]).getByText('Amarr VIII')).toBeInTheDocument();
  });
});
