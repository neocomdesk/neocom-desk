import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import { STALE_AFTER } from '@/esi/cache';
import type { TheraConnectionsResult } from '@/lib/eveScout';
import { BASIS_HOLE_EXIT, gateRecord, resetBasisStores, theraHole } from '@/test/routeBasis';
import type { RouteHolesState } from './useRouteHoles';
import { NO_HOLE_OVERRIDES, ROUTE_HOLES_KEY, useRouteHoleQuery } from './routeHoleSettings';
import { useRouteQuery } from './routeRules';
import { ROUTE_BRIDGES_KEY, useRouteBridgeQuery } from './routeBridgeSettings';
import { useActiveCharacter } from '@/stores/activeCharacter';

const holes = vi.hoisted(() => ({ state: { kind: 'off' } as RouteHolesState }));
const gates = vi.hoisted(() => ({ records: undefined as unknown }));
const thera = vi.hoisted(() => ({ load: vi.fn() }));
const sov = vi.hoisted(() => ({ load: vi.fn() }));
const affiliations = vi.hoisted(() => ({ resolve: vi.fn() }));

vi.mock('@/esi/globalCache', () => ({ loadGlobalCached: () => sov.load() }));
vi.mock('@/features/character/affiliations', () => ({
  resolveCurrentAffiliations: (ids: number[]) => affiliations.resolve(ids),
}));

vi.mock('./useRouteHoles', () => ({ useRouteHoles: () => holes.state }));
vi.mock('./ansiblexGates', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./ansiblexGates')>()),
  useAnsiblexGates: () => gates.records,
}));
vi.mock('@/lib/eveScout', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/eveScout')>()),
  loadTheraConnections: () => thera.load(),
}));

import { loadJumpBasis, useJumpBasis } from './jumpBasis';
import { useJumpBasisInputs } from './jumpBasisInputs';

const HUB = 30000001;
const BRIDGED = 30000009;

function ready(list = [theraHole('a')]): RouteHolesState {
  return { kind: 'ready', holes: list, listed: list, fetchedAt: new Date(0), now: 0 };
}

async function bridgesOn(on: boolean) {
  await db.settings.put({ key: ROUTE_BRIDGES_KEY, value: on });
}

async function holesOn() {
  await db.settings.put({ key: ROUTE_HOLES_KEY, value: true });
}

beforeEach(async () => {
  await db.settings.clear();
  await db.ansiblexGates.clear();
  resetBasisStores();
  holes.state = { kind: 'off' };
  gates.records = [];
  thera.load.mockReset();
  sov.load.mockReset();
  affiliations.resolve.mockReset();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
});

async function settled(preference?: 'shortest') {
  const hook = renderHook(() => useJumpBasis(preference));
  await waitFor(() => expect(hook.result.current.hydrated).toBe(true));
  return hook;
}

describe('useJumpBasis', () => {
  it('keys the basis by route, holes and bridges, and leaves the Route Ship rule out', async () => {
    const { result } = await settled();
    expect(result.current.key).toBe('prefer-highsec:50:||');
    expect(result.current.rules).not.toHaveProperty('barredFromHighsec');
    expect(result.current.network.extraConnections).toEqual([]);
  });

  it('routes by a page preference over the saved default', async () => {
    const { result } = await settled('shortest');
    expect(result.current.rules.preference).toBe('shortest');
    expect(result.current.key).toBe('shortest:50:||');
  });

  it('adds the saved Ansiblex gates as one-jump connections once bridges are on', async () => {
    await bridgesOn(true);
    gates.records = [gateRecord(HUB, BRIDGED)];
    const { result } = await settled();
    expect(result.current.network.oneWayConnections).toEqual([
      [HUB, BRIDGED],
      [BRIDGED, HUB],
    ]);
    expect(result.current.key).toBe(`prefer-highsec:50:||${HUB}>${BRIDGED},${BRIDGED}>${HUB}`);
  });

  it('ignores saved gates while bridges are off', async () => {
    gates.records = [gateRecord(HUB, BRIDGED)];
    const { result } = await settled();
    expect(result.current.network.extraConnections).toEqual([]);
    expect(result.current.key).toBe('prefer-highsec:50:||');
  });

  it('waits for the saved gates before it is hydrated, but only when bridges are on', async () => {
    await bridgesOn(true);
    gates.records = undefined;
    const waiting = renderHook(() => ({
      basis: useJumpBasis(),
      route: useRouteQuery(),
      bridge: useRouteBridgeQuery(null),
    }));
    await waitFor(() => expect(waiting.result.current.route.hydrated).toBe(true));
    await waitFor(() => expect(waiting.result.current.bridge.hydrated).toBe(true));
    expect(waiting.result.current.basis.hydrated).toBe(false);
    expect(waiting.result.current.basis.network.extraConnections).toEqual([]);

    gates.records = [];
    waiting.rerender();
    expect(waiting.result.current.basis.hydrated).toBe(true);
  });

  it('does not wait for saved gates while bridges are off', async () => {
    gates.records = undefined;
    const { result } = await settled();
    expect(result.current.hydrated).toBe(true);
  });

  it('adds the wormhole ends to the key and the network', async () => {
    holes.state = ready();
    const { result } = await settled();
    expect(result.current.key).toBe(`prefer-highsec:50:|${BASIS_HOLE_EXIT}:thera|`);
    expect(result.current.network.extraConnections?.length).toBeGreaterThan(0);
  });

  it('waits for the wormhole list while wormholes are on', async () => {
    await holesOn();
    holes.state = { kind: 'loading' };
    const waiting = renderHook(() => ({
      basis: useJumpBasis(),
      route: useRouteQuery(),
      holeQuery: useRouteHoleQuery(NO_HOLE_OVERRIDES),
      bridge: useRouteBridgeQuery(null),
    }));
    await waitFor(() => expect(waiting.result.current.holeQuery.enabled).toBe(true));
    await waitFor(() => expect(waiting.result.current.holeQuery.hydrated).toBe(true));
    await waitFor(() => expect(waiting.result.current.route.hydrated).toBe(true));
    await waitFor(() => expect(waiting.result.current.bridge.hydrated).toBe(true));
    expect(waiting.result.current.basis.hydrated).toBe(false);

    holes.state = ready();
    waiting.rerender();
    expect(waiting.result.current.basis.hydrated).toBe(true);
  });

  it('keeps the same network while the wormhole list is re-fetched with the same ends', async () => {
    holes.state = ready();
    const { result, rerender } = await settled();
    const before = result.current.network;
    const key = result.current.key;
    holes.state = ready([theraHole('b')]);
    rerender();
    expect(result.current.network).toBe(before);
    expect(result.current.key).toBe(key);
  });
});

describe('loadJumpBasis', () => {
  it('reads the saved rules and no Route Ship rule', async () => {
    const basis = await loadJumpBasis();
    expect(basis.rules).toEqual({ preference: 'prefer-highsec', securityPenalty: 50, avoid: [] });
    expect(basis.rules).not.toHaveProperty('barredFromHighsec');
    expect(basis.network.extraConnections).toEqual([]);
  });

  it('adds the saved Ansiblex gates once bridges are on', async () => {
    await bridgesOn(true);
    await db.ansiblexGates.put(gateRecord(HUB, BRIDGED));
    const basis = await loadJumpBasis();
    expect(basis.network.oneWayConnections).toContainEqual([HUB, BRIDGED]);
  });

  it('counts no bridges when the saved gates cannot be read', async () => {
    await bridgesOn(true);
    vi.spyOn(db.ansiblexGates, 'orderBy').mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    const basis = await loadJumpBasis();
    expect(basis.network.oneWayConnections).toEqual([]);
  });

  it('ignores saved gates while bridges are off', async () => {
    await db.ansiblexGates.put(gateRecord(HUB, BRIDGED));
    expect((await loadJumpBasis()).network.extraConnections).toEqual([]);
  });

  it('adds the open wormholes once the wormhole list is on and readable', async () => {
    await holesOn();
    const ok: TheraConnectionsResult = {
      kind: 'ok',
      connections: [theraHole('a')],
      fetchedAt: new Date(0),
    };
    thera.load.mockResolvedValue(ok);
    const basis = await loadJumpBasis();
    expect(basis.network.extraConnections?.length).toBeGreaterThan(0);
  });

  it('counts no wormholes when the list cannot be read', async () => {
    await holesOn();
    thera.load.mockResolvedValue({ kind: 'unavailable' });
    expect((await loadJumpBasis()).network.extraConnections).toEqual([]);
  });

  it('never reads the wormhole list while wormholes are off', async () => {
    await loadJumpBasis();
    expect(thera.load).not.toHaveBeenCalled();
  });
});

describe('Ansiblex access in the jump basis', () => {
  const MINE = 99000001;
  const THEIRS = 99000002;
  const PILOT = 91000001;
  const ALT = 91000002;

  const claim = (systemId: number, allianceId: number) => ({
    solar_system_id: systemId,
    claim: { alliance: { alliance_id: allianceId } },
  });

  function sovHeld() {
    sov.load.mockResolvedValue({
      data: { solar_systems: [claim(HUB, MINE), claim(BRIDGED, THEIRS)] },
      fetchedAt: new Date(0),
    });
  }

  beforeEach(async () => {
    await bridgesOn(true);
    await db.ansiblexGates.put(gateRecord(HUB, BRIDGED));
    gates.records = [gateRecord(HUB, BRIDGED)];
    affiliations.resolve.mockImplementation(async ([id]: number[]) => {
      const alliance = id === PILOT ? MINE : THEIRS;
      return new Map([[id, { character_id: id, corporation_id: 1, alliance_id: alliance }]]);
    });
    useActiveCharacter.setState({ activeCharacterId: PILOT, hydrated: true });
  });

  it('keeps only the direction whose start the Character’s alliance holds', async () => {
    sovHeld();
    const { result } = await settled();
    await waitFor(() => expect(result.current.network.oneWayConnections).toEqual([[HUB, BRIDGED]]));
    expect((await loadJumpBasis()).network.oneWayConnections).toEqual([[HUB, BRIDGED]]);
  });

  it('re-plans when the active Character changes', async () => {
    sovHeld();
    const { result } = await settled();
    await waitFor(() => expect(result.current.key).toMatch(`${HUB}>${BRIDGED}`));
    const before = result.current.key;

    act(() => useActiveCharacter.setState({ activeCharacterId: ALT }));
    await waitFor(() => expect(result.current.network.oneWayConnections).toEqual([[BRIDGED, HUB]]));
    expect(result.current.key).not.toBe(before);
  });

  it('uses the Character it is asked about over the active one', async () => {
    sovHeld();
    expect((await loadJumpBasis(ALT)).network.oneWayConnections).toEqual([[BRIDGED, HUB]]);
  });

  it('reads sov and alliance again on a tab left open', async () => {
    sovHeld();
    const { result } = await settled();
    await waitFor(() => expect(result.current.network.oneWayConnections).toEqual([[HUB, BRIDGED]]));

    sov.load.mockResolvedValue({
      data: { solar_systems: [claim(HUB, THEIRS), claim(BRIDGED, MINE)] },
      fetchedAt: new Date(0),
    });
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 2 * STALE_AFTER.default);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(result.current.network.oneWayConnections).toEqual([[BRIDGED, HUB]]));
    later.mockRestore();
  });

  it.each([
    ['alliance', () => affiliations.resolve.mockResolvedValue(new Map())],
    ['sov', () => sov.load.mockRejectedValue(new Error('offline'))],
  ])('keeps a closed direction closed when the %s reread fails', async (_, fail) => {
    sovHeld();
    const seen = new Set<string>();
    const { result } = renderHook(() => {
      const basis = useJumpBasis();
      seen.add(JSON.stringify(basis.network.oneWayConnections));
      return basis;
    });
    const known = [[HUB, BRIDGED]];
    await waitFor(() => expect(result.current.network.oneWayConnections).toEqual(known));
    seen.clear();

    const later = vi.spyOn(Date, 'now');
    const reread = (windows: number) => {
      const calls = affiliations.resolve.mock.calls.length;
      later.mockReturnValue(start + windows * STALE_AFTER.default);
      act(() => void document.dispatchEvent(new Event('visibilitychange')));
      return waitFor(() => expect(affiliations.resolve.mock.calls.length).toBeGreaterThan(calls));
    };
    const start = Date.now();
    fail();
    await reread(2);

    affiliations.resolve.mockResolvedValue(
      new Map([[PILOT, { character_id: PILOT, corporation_id: 1, alliance_id: THEIRS }]])
    );
    sovHeld();
    await reread(4);
    const moved = [[BRIDGED, HUB]];
    await waitFor(() => expect(result.current.network.oneWayConnections).toEqual(moved));
    expect([...seen]).toEqual([JSON.stringify(known), JSON.stringify(moved)]);
    later.mockRestore();
  });

  it('keeps the bridge, unchecked, while the sov data is still loading', async () => {
    sov.load.mockReturnValue(new Promise(() => {}));
    const { result } = await settled();
    expect(result.current.network.oneWayConnections).toHaveLength(2);
  });

  it('keeps the bridge, unchecked, when the sov data cannot be read', async () => {
    sov.load.mockRejectedValue(new Error('offline'));
    const basis = await loadJumpBasis();
    expect(basis.bridges?.map((hop) => hop.unchecked)).toEqual([true, true]);
  });

  it('reads no sov data for a visitor, and keeps the bridge unchecked', async () => {
    useActiveCharacter.setState({ activeCharacterId: null });
    const basis = await loadJumpBasis();
    expect(basis.bridges?.map((hop) => hop.unchecked)).toEqual([true, true]);
    expect(sov.load).not.toHaveBeenCalled();
  });

  it.each([
    ['an Archon', 547, 0],
    ['a Rhea', 902, 2],
    ['a Rorqual', 883, 2],
  ])('gives the Route Ship %s (group %i) %i bridge hops', async (_name, shipGroupId, hops) => {
    useActiveCharacter.setState({ activeCharacterId: null });
    const { result } = renderHook(() => useJumpBasisInputs({ shipGroupId }));
    await waitFor(() => expect(result.current.bridges).not.toBeNull());
    expect(result.current.bridges).toHaveLength(hops);
  });

  it('reads no sov data while bridges are off', async () => {
    await bridgesOn(false);
    await loadJumpBasis();
    const { result } = await settled();
    expect(result.current.network.oneWayConnections).toEqual([]);
    expect(sov.load).not.toHaveBeenCalled();
  });
});
