import { render, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FittingItemState, FittingModule, FittingModuleResult } from '@/engine/fittings/types';
import { FittingRing } from './FittingRing';
import type { ShipHologram } from './ring/ShipHologram';

const LAUNCHER = 2410;
const CLOAK = 11578;

const drawn = vi.fn<(props: ComponentProps<typeof ShipHologram>) => null>(() => null);
vi.mock('./ring/ShipHologram', () => ({
  ShipHologram: (props: ComponentProps<typeof ShipHologram>) => drawn(props),
}));

const ring = (
  states: [FittingItemState, FittingItemState],
  edited: boolean,
  {
    reached = states,
    covered = false,
    chargeSpeed,
  }: { reached?: FittingItemState[]; covered?: boolean; chargeSpeed?: number } = {}
) => {
  const modules: FittingModule[] = [LAUNCHER, CLOAK].map((typeId, slotIndex) => ({
    slot: 'high',
    slotIndex,
    typeId,
    state: states[slotIndex]!,
  }));
  return (
    <MemoryRouter>
      <FittingRing
        fitting={{ name: 'Test', shipTypeId: 24698, modules, drones: [], cargo: [] }}
        edited={edited}
        covered={covered}
        stats={null}
        moduleResults={reached.map(
          (state, i) =>
            ({ state, ...(i === 0 && { weapon: { chargeSpeed } }) }) as FittingModuleResult
        )}
      />
    </MemoryRouter>
  );
};

const NOTHING = { slots: [], modules: [] };
const playing = () => drawn.mock.lastCall![0].playing;

describe('what the ring runs on its ship', () => {
  beforeEach(() => void drawn.mockClear());

  it('opens quiet, and plays a module once it is switched on', async () => {
    const { rerender } = render(ring(['active', 'online'], false));
    await waitFor(() => expect(playing()).toEqual(NOTHING));
    rerender(ring(['active', 'active'], true));
    expect(playing()).toEqual({ slots: [1], modules: [CLOAK] });
    rerender(ring(['active', 'offline'], true));
    expect(playing()).toEqual(NOTHING);
  });

  it('waits for a sheet over the ring to close before it plays', async () => {
    const { rerender } = render(ring(['offline', 'offline'], false));
    rerender(ring(['active', 'offline'], true, { covered: true }));
    expect(playing()).toEqual(NOTHING);
    rerender(ring(['active', 'offline'], true));
    expect(playing()).toEqual({ slots: [0], modules: [LAUNCHER] });
  });

  it('gives the ship the speed the fit gives its missiles', () => {
    const { rerender } = render(ring(['active', 'offline'], false));
    expect(drawn.mock.lastCall![0].speeds).toEqual({});
    rerender(ring(['active', 'offline'], false, { chargeSpeed: 8600 }));
    expect(drawn.mock.lastCall![0].speeds).toEqual({ 0: 8600 });
  });

  it('goes by the state a module reached, not the one asked for', async () => {
    const { rerender } = render(ring(['offline', 'offline'], false));
    rerender(ring(['active', 'offline'], true, { reached: ['online', 'offline'] }));
    await waitFor(() => expect(playing()).toEqual(NOTHING));
  });
});
