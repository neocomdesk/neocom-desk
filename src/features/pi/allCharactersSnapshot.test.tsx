import { type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import { gas, host, snapshotOf } from './plan/planFixture.testutil';
import type { AllColonies } from './allCharactersSnapshot';

const ME = 7;
const ALT = 8;
const FULL = vi.hoisted(() => ({
  customs: 5,
  accounting: 5,
  commandCenterUpgrades: 5,
  interplanetaryConsolidation: 5,
}));
const loadOwn = vi.hoisted(() => vi.fn());
vi.mock('./goalPlannerSnapshot', () => ({
  loadGoalPlannerSnapshot: loadOwn,
  loadGoalPlannerPrices: () => new Promise(() => {}),
}));
vi.mock('./pilotPiSkills', () => ({
  loadPilotPiSkills: async () => FULL,
  UNKNOWN_PI_SKILLS: FULL,
}));
vi.mock('@/features/character/systemSecurity', () => ({
  loadSystemNameAndSecurity: async () => ({ name: 'Tanoo', security: 0.9 }),
}));

vi.mock('./names', () => ({
  loadPlanetNames: async (ids: number[]) => new Map(ids.map((id) => [id, `Planet of ${id}`])),
}));

const { AllCharactersProvider } = await import('./allCharactersSnapshot');
const { usePiSnapshot } = await import('./usePiSnapshot');
const { usePlanetRichness } = await import('./richnessOverride');
const { lineageOf } = await import('./snapshotLineage');

const alt = snapshotOf([gas(), host()]);
const read: AllColonies = {
  roster: {
    colonies: alt.colonies.map((planet) => ({
      characterId: ALT,
      characterName: 'Alt',
      planet,
      detail: alt.details.get(planet.planet_id) ?? null,
      oldestFetchedAt: new Date(0),
    })),
    skipped: [],
    notLoaded: [],
    noColonies: [{ characterId: 9, name: 'Idle', fetchedAt: new Date(0) }],
  },
  rosterRefresh: { skills: new Map([[ALT, FULL]]), live: new Set([ALT]) },
  activeCharacterName: 'Me',
};

let props: { data: AllColonies | null; failed: boolean };
const wrapper = ({ children }: { children: ReactNode }) => (
  <AllCharactersProvider characterId={ME} reloadKey={0} {...props}>
    {children}
  </AllCharactersProvider>
);
const mount = () =>
  renderHook(
    () => {
      const { snapshot } = usePiSnapshot(ME);
      return { snapshot, richness: usePlanetRichness(ME, snapshot?.owners) };
    },
    { wrapper }
  );

beforeEach(async () => {
  await db.planetRichness.clear();
  loadOwn.mockImplementation(async (): Promise<GoalPlannerSnapshot> => ({
    ...snapshotOf([host()]),
    needsReauth: false,
    fetchFailed: false,
    fetchedAt: null,
    planetNames: new Map([[host().id, 'Tanoo I']]),
    systemNames: new Map(),
    customsOverrides: {},
    accountingLevel: 5,
  }));
});

describe('AllCharactersProvider', () => {
  it('waits for every character, then serves all their planets and slots', async () => {
    props = { data: { ...read, rosterRefresh: null }, failed: false };
    const { result, rerender } = mount();
    await waitFor(() => expect(loadOwn).toHaveResolved());
    expect(result.current.snapshot).toBeNull();
    props = { data: read, failed: false };
    rerender();
    await waitFor(() => expect(result.current.snapshot?.colonies).toHaveLength(3));
    expect(result.current.snapshot?.crew?.slots).toEqual({ allowed: 18, max: 18, assumed: false });
    expect(result.current.snapshot?.systemNames.size).toBe(1);
    expect(result.current.snapshot?.planetNames.get(gas().id)).toBe(`Planet of ${gas().id}`);
  });

  it('keeps the planets shown while a refresh runs, on one lineage', async () => {
    props = { data: read, failed: false };
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.snapshot).not.toBeNull());
    const first = result.current.snapshot!;
    props = { data: { ...read, rosterRefresh: null }, failed: false };
    rerender();
    expect(result.current.snapshot).toBe(first);
    props = { data: { ...read }, failed: false };
    rerender();
    await waitFor(() => expect(result.current.snapshot).not.toBe(first));
    expect(lineageOf(result.current.snapshot!)).toBe(lineageOf(first));
  });

  it('falls back to this character when the others could not be read', async () => {
    props = { data: null, failed: true };
    const { result } = mount();
    await waitFor(() => expect(result.current.snapshot?.colonies).toHaveLength(1));
  });

  it('uses each owner’s saved resource order on a planet they share', async () => {
    props = { data: read, failed: false };
    const { result } = mount();
    await waitFor(() => expect(result.current.snapshot).not.toBeNull());
    await act(() =>
      db.planetRichness.bulkPut([
        {
          id: `${ME}:${host().id}`,
          characterId: ME,
          planetId: host().id,
          order: [1],
          updatedAt: 1,
        },
        {
          id: `${ALT}:${host().id}`,
          characterId: ALT,
          planetId: host().id,
          order: [2],
          updatedAt: 1,
        },
      ])
    );
    await waitFor(() =>
      expect([...(result.current.richness?.values() ?? [])].sort()).toEqual([[1], [2]])
    );
  });
});
