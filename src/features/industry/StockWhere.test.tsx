import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';
import type { OwnedStockDetection } from './ownedStockDetection';
import { StockWhere } from './StockWhere';

const details = vi.hoisted(() => ({ value: new Map<string, unknown>() }));
vi.mock('@/features/places', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/places')>()),
  usePlaceDetails: () => details.value,
}));
vi.mock('@/features/route/currentSystem', () => ({
  useCurrentSystem: () => ({ systemId: 100, loaded: true }),
}));
vi.mock('@/features/route/jumpBasis', () => ({ useJumpBasis: () => ({}) }));

function known(systemId: number, security: number, jumps: number) {
  return { systemId, security, name: undefined, jumps: { kind: 'known', jumps } };
}

function placement(locationId: number, quantity: number): OwnedStockPlacement {
  return { characterId: 1, locationId, locationType: 'station', quantity };
}

function detectionOf(placements: OwnedStockPlacement[], lowerBound = false): OwnedStockDetection {
  return {
    scopedQuantityFor: () => 0,
    scopedPlacementsFor: () => placements,
    lowerBound,
    incompleteCharacters: [],
    characterNameFor: () => 'Pilot',
    corporationNameFor: () => 'Corp',
    locationLabelFor: (p) => (p.locationId === 1 ? 'Jita IV' : 'Amarr VIII'),
  };
}

describe('StockWhere', () => {
  it('shows nothing when no placement is in scope', () => {
    const { container } = render(
      <MemoryRouter>
        <StockWhere detection={detectionOf([])} typeID={34} materialName="Tritanium" />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows dashes and the incomplete note when a place is unresolved', async () => {
    details.value = new Map([
      ['1:1', { systemId: null, security: null, jumps: { kind: 'unknown', reason: 'noRoute' } }],
    ]);
    render(
      <MemoryRouter>
        <StockWhere
          detection={detectionOf([placement(1, 5)], true)}
          typeID={34}
          materialName="Tritanium"
        />
      </MemoryRouter>
    );
    await userEvent.click(screen.getByRole('button', { name: /Where Tritanium is held/ }));
    const body = (await screen.findAllByRole('row')).slice(1);
    expect(within(body[0]).getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText(/did not fully load/)).toBeInTheDocument();
  });

  it('lists each place nearest first with its security and quantity', async () => {
    render(
      <MemoryRouter>
        <StockWhere
          detection={detectionOf([placement(2, 50), placement(1, 400)])}
          typeID={34}
          materialName="Tritanium"
        />
      </MemoryRouter>
    );
    details.value = new Map([
      ['1:1', known(100, 0.9, 0)],
      ['1:2', known(200, 0.4, 7)],
    ]);
    await userEvent.click(screen.getByRole('button', { name: /Where Tritanium is held/ }));
    const rows = await screen.findAllByRole('row');
    const body = rows.slice(1);
    expect(within(body[0]).getByText('Jita IV')).toBeInTheDocument();
    expect(within(body[0]).getByText('0')).toBeInTheDocument();
    expect(within(body[0]).getByText('0.9')).toBeInTheDocument();
    expect(within(body[0]).getByText('400')).toBeInTheDocument();
    expect(within(body[1]).getByText('7')).toBeInTheDocument();
    expect(within(body[1]).getByText('Amarr VIII')).toBeInTheDocument();
  });
});
