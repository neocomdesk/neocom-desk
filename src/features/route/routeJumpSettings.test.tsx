import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const sde = vi.hoisted(() => ({
  positions: vi.fn(),
  systems: vi.fn(),
  stations: vi.fn(),
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadSystemPositions: sde.positions,
  loadNpcStations: sde.stations,
}));
vi.mock('@/sde/solarSystems', () => ({ loadSolarSystemsById: sde.systems }));

const SHIP = { typeId: 1, name: 'Hull', groupId: 898, massKg: 1, drive: [4, 16273, 1000] as const };
const JUMP_FREIGHTER = { ...SHIP, groupId: 902, drive: [5, 17888, 10_000] as const };
const route = vi.hoisted(() => ({ ship: null as unknown }));
vi.mock('./routeShip', () => ({
  useRouteShipMass: () => ({ ship: route.ship, hulls: [], holeTable: {} }),
}));
const trained = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock('@/features/skills/correctedSkills', () => ({ loadCorrectedSkills: trained.load }));

let useRouteJump: typeof import('./routeJumpSettings').useRouteJump;
let setDocks: (on: boolean) => Promise<void>;

const JITA = 30000142;
const mapReads = () => {
  sde.positions.mockResolvedValue([JITA, 0, 0, 0]);
  sde.systems.mockResolvedValue(new Map([[JITA, { id: JITA, security: 0.9, regionId: 1 }]]));
};

beforeEach(async () => {
  route.ship = SHIP;
  trained.load.mockReset();
  sde.positions.mockReset();
  sde.systems.mockReset();
  sde.stations.mockReset();
  sde.stations.mockResolvedValue([{ id: 60003760, name: 'Jita IV - Moon 4', systemId: JITA }]);
  vi.resetModules();
  const settings = await import('./routeJumpSettings');
  const docks = await import('./routeDocks');
  useRouteJump = settings.useRouteJump;
  setDocks = (on) => docks.useRouteJumpDocks.getState().setValue(on);
  await settings.useRouteJumpsEnabled.getState().setValue(true);
  await setDocks(true);
});
afterEach(() => vi.restoreAllMocks());

describe('useRouteJump', () => {
  it('plans jump legs once the system map reads', async () => {
    sde.positions.mockResolvedValue([30000142, 0, 0, 0]);
    sde.systems.mockResolvedValue(
      new Map([[30000142, { id: 30000142, security: 0.9, regionId: 1 }]])
    );
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.setup).not.toBeNull());
    expect(result.current.unavailable).toBe(false);
  });

  it('says jump data is unavailable when the map cannot be read, and retries on reconnect', async () => {
    sde.positions.mockRejectedValueOnce(new Error('offline'));
    sde.systems.mockResolvedValue(null);
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.unavailable).toBe(true));
    expect(result.current.setup).toBeNull();
    expect(result.current.ready).toBe(true);

    sde.positions.mockResolvedValue([30000142, 0, 0, 0]);
    sde.systems.mockResolvedValue(
      new Map([[30000142, { id: 30000142, security: 0.9, regionId: 1 }]])
    );
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(result.current.setup).not.toBeNull());
    expect(result.current.unavailable).toBe(false);
  });

  it('recovers on reconnect when only the systems read came back empty', async () => {
    sde.positions.mockResolvedValue([30000142, 0, 0, 0]);
    sde.systems.mockResolvedValueOnce(null);
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.unavailable).toBe(true));

    sde.systems.mockResolvedValue(
      new Map([[30000142, { id: 30000142, security: 0.9, regionId: 1 }]])
    );
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(result.current.setup).not.toBeNull());
    expect(result.current.unavailable).toBe(false);
  });

  it('keeps one setup across renders, so the route does not replan on its own', async () => {
    mapReads();
    const { result, rerender } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.setup?.docks?.has(JITA)).toBe(true));
    const setup = result.current.setup;
    rerender();
    expect(result.current.setup).toBe(setup);
  });

  it('carries the dock systems while Land where I can dock is on, and changes its key when it is turned off', async () => {
    mapReads();
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.setup?.docks?.has(JITA)).toBe(true));
    const onKey = result.current.setup!.key;

    await act(() => setDocks(false));
    await waitFor(() => expect(result.current.setup?.docks).toBeNull());
    expect(result.current.setup!.key).not.toBe(onKey);
  });

  it('plans without the dock rule while the dock list cannot load', async () => {
    mapReads();
    sde.stations.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.setup).not.toBeNull());
    expect(result.current.setup!.docks).toBeNull();
  });

  it("cuts a jump freighter's fuel by the active Character's Jump Freighters level", async () => {
    mapReads();
    route.ship = JUMP_FREIGHTER;
    trained.load.mockResolvedValue({
      skillsResult: { data: { skills: [], total_sp: 0 } },
      trained: new Map([
        [21611, { level: 5 }],
        [21610, { level: 5 }],
        [29029, { level: 1 }],
      ]),
    });
    const { useActiveCharacter } = await import('@/stores/activeCharacter');
    useActiveCharacter.setState({ activeCharacterId: 7 });
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.setup?.drive.fuelPerLy).toBeCloseTo(4500));
    expect(result.current.skills).toMatchObject({ jumpFreighters: 1, assumed: false });
  });

  it('assumes Jump Freighters V when the skills are unknown', async () => {
    mapReads();
    route.ship = JUMP_FREIGHTER;
    const { result } = renderHook(() => useRouteJump());
    await waitFor(() => expect(result.current.setup?.drive.fuelPerLy).toBeCloseTo(2500));
    expect(result.current.skills?.assumed).toBe(true);
  });
});
