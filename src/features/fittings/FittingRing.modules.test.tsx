import { render, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FittingItemState, FittingModule } from '@/engine/fittings/types';
import { FittingRing } from './FittingRing';
import type { ShipHologram } from './ring/ShipHologram';

const LAUNCHER = 2410;
const BOOSTER = 10858;
const CLOAK = 11578;

const drawn = vi.fn<(props: ComponentProps<typeof ShipHologram>) => null>(() => null);
vi.mock('./ring/ShipHologram', () => ({
  ShipHologram: (props: ComponentProps<typeof ShipHologram>) => drawn(props),
}));
vi.mock('@/sde/loadSde', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/loadSde')>()),
  loadTypes: () =>
    Promise.resolve({
      [LAUNCHER]: { groupID: 510 },
      [BOOSTER]: { groupID: 40 },
      [CLOAK]: { groupID: 330 },
    }),
}));

const module = (
  slot: FittingModule['slot'],
  slotIndex: number,
  typeId: number,
  state: FittingItemState = 'active'
): FittingModule => ({ slot, slotIndex, typeId, state });

const ring = (
  modules: FittingModule[],
  moduleResults?: ComponentProps<typeof FittingRing>['moduleResults']
) => (
  <MemoryRouter>
    <FittingRing
      fitting={{ name: 'Test', shipTypeId: 24698, modules, drones: [], cargo: [] }}
      stats={null}
      moduleResults={moduleResults}
    />
  </MemoryRouter>
);

const running = () => drawn.mock.lastCall?.[0].running;

describe('what the ring runs on its ship', () => {
  beforeEach(() => drawn.mockClear());

  it('follows each module as it is switched', async () => {
    const booster = module('medium', 0, BOOSTER);
    const { rerender } = render(ring([module('high', 0, LAUNCHER), booster]));
    await waitFor(() =>
      expect(running()).toEqual({ highSlots: [0], modules: [LAUNCHER, BOOSTER] })
    );
    for (const state of ['online', 'offline'] as const) {
      rerender(ring([module('high', 0, LAUNCHER, state), booster]));
      expect(running()).toEqual({ highSlots: [], modules: [BOOSTER] });
    }
  });

  it('goes by the state a module reached, not the one asked for', async () => {
    const reached = [{ state: 'online' }] as ComponentProps<typeof FittingRing>['moduleResults'];
    render(ring([module('high', 0, LAUNCHER)], reached));
    await waitFor(() => expect(running()).toEqual({ highSlots: [], modules: [] }));
  });

  it('shows a cloak only once the rest is off', async () => {
    const cloak = module('high', 1, CLOAK);
    const { rerender } = render(ring([module('high', 0, LAUNCHER), cloak]));
    await waitFor(() => expect(running()).toEqual({ highSlots: [0], modules: [LAUNCHER] }));
    rerender(ring([module('high', 0, LAUNCHER, 'offline'), cloak]));
    expect(running()).toEqual({ highSlots: [1], modules: [CLOAK] });
  });
});
