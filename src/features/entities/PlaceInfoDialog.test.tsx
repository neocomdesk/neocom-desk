import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';

const STRUCTURE = 1_030_000_000_000;

vi.mock('@/features/character/stations', () => ({
  loadStationName: vi.fn(async (id: number) =>
    id === 60003760 ? 'Jita IV - Moon 4 - Caldari Navy Assembly Plant' : null
  ),
  loadStationSystemId: vi.fn(async (id: number) => (id === 60003760 ? 30000142 : null)),
}));
vi.mock('@/features/character/structures', () => ({
  listCachedStructurePlaces: vi.fn(async () => [
    { id: 1000000000001, name: 'Jita - Keepstar of Trade', systemId: 30000142, typeId: 35834 },
    { id: 1000000000002, name: 'Amarr - Elsewhere', systemId: 30002187, typeId: 35832 },
  ]),
  loadStructureName: vi.fn(async (characterId: number) =>
    characterId === 7 ? 'Perimeter - Tranquility Trading Tower' : null
  ),
  loadStructureSystemId: vi.fn(async (characterId: number) =>
    characterId === 7 ? 30000144 : null
  ),
}));
vi.mock('@/features/character/systemSecurity', () => ({
  loadSystemName: vi.fn(
    async (id: number) => ({ 30000142: 'Jita', 30000144: 'Perimeter' })[id] ?? null
  ),
  loadSystemSecurity: vi.fn(async () => 0.9),
}));
const CNAP = {
  id: 60003760,
  name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant',
  services: ['clone', 'repair'],
  ownerCorporationId: 1000035,
};
const FITTING_ONLY = {
  id: 60000001,
  name: 'Jita V - Moon 2 - Hyasyoda Refinery',
  services: ['fitting'],
};
vi.mock('@/features/places/systemStations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/places/systemStations')>()),
  loadSystemStations: vi.fn(async () => new Map([[30000142, [CNAP, FITTING_ONLY]]])),
  loadStationById: vi.fn(async () => new Map([[CNAP.id, CNAP]])),
}));
vi.mock('@/sde/npcCorporations', () => ({
  loadNpcCorporations: vi.fn(async () => ({
    corporationById: (id: number) =>
      id === 1000035 ? { id, name: 'Caldari Navy', ticker: 'CN' } : undefined,
    factionName: () => undefined,
  })),
}));
vi.mock('@/sde/agents', () => ({
  loadAgents: vi.fn(async () => ({
    agents: [
      {
        id: 3001,
        name: 'Aariro Iskami',
        level: 4,
        divisionId: 24,
        corporationId: 1000035,
        stationId: 60003760,
        isLocator: false,
      },
    ],
    divisionName: (id: number) => (id === 24 ? 'Security' : undefined),
  })),
}));
vi.mock('@/sde/loadSde', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/loadSde')>()),
  loadPiSystemPlanets: vi.fn(async () => ({ 30000142: { barren: 2, gas: 1 } })),
  loadPlanetSystems: vi.fn(async () => ({})),
  loadPiPlanetRadius: vi.fn(async () => ({})),
  loadPi: vi.fn(async () => ({ raw: [] })),
  loadTypes: vi.fn(async () => ({
    '603': { name: 'Merlin', groupID: 25, volume: 1 },
    '212': { name: 'Mjolnir Light Missile', groupID: 384, volume: 1 },
  })),
  loadGroupCategories: vi.fn(async () => ({ '25': 6, '384': 8 })),
}));
vi.mock('@/features/route/routeSafetyData', () => ({
  loadSystemActivity: vi.fn(async () => ({
    kills: new Map([
      [30000142, { shipKills: 4, podKills: 1, npcKills: 120 }],
      [30000144, { shipKills: 7, podKills: 0, npcKills: 0 }],
    ]),
    jumps: new Map([[30000142, 412]]),
    fetchedAt: new Date(),
  })),
}));
vi.mock('@/features/travel/routeKillsData', () => ({
  RECENT_KILLS_TTL_MS: 300000,
  resolveKillLocations: vi.fn(
    async () => new Map([[50000001, { kind: 'station', name: 'Jita Gate' }]])
  ),
  loadSystemRecentKills: vi.fn(async () => ({
    ok: true,
    kills: [
      {
        killmailId: 11,
        time: Date.now() - 600000,
        locationId: 50000001,
        attackers: [{ characterId: 1, shipTypeId: 603 }],
        victim: { characterId: null, corporationId: null, allianceId: null, shipTypeId: 603 },
        value: 4200000,
      },
      {
        killmailId: 12,
        time: Date.now() - 600000,
        locationId: null,
        attackers: [],
        victim: { characterId: null, corporationId: null, allianceId: null, shipTypeId: 670 },
        value: 100000,
      },
    ],
  })),
}));
vi.mock('@/lib/zkillboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/zkillboard')>()),
  fetchSystemStats: vi.fn(async () => ({
    ok: true,
    value: {
      week: { kills: 1575, pilots: 797, corporations: 399, alliances: 128, ships: 222 },
      soloRatio: 42.7,
      avgGangSize: 2.1,
      weekHours: Array.from({ length: 7 }, (_, day) =>
        Array.from({ length: 24 }, (_, h) => (day === 0 ? h : 0))
      ),
      months: [
        { year: 2026, month: 11, ships: 8023 },
        { year: 2026, month: 12, ships: 747 },
      ],
      topLists: {
        ships: [
          { id: 212, name: 'Mjolnir Light Missile', kills: 300 },
          { id: 603, name: 'Merlin', kills: 259 },
        ],
        corporations: [{ id: 98000001, name: 'Red Lantern Raiders', kills: 264 }],
        locations: Array.from({ length: 6 }, (_, i) => ({
          id: 50000001 + i,
          name: `Stargate (Gate ${i + 1})`,
          kills: 639 - i,
        })),
      },
    },
  })),
}));
vi.mock('@/features/travel/starMap/useStarMapModel', () => ({
  loadStarMapModel: vi.fn(async () => ({
    byId: new Map([[30000142, { constellationId: 20000020 }]]),
    constellationName: () => 'Ameinaka',
  })),
}));
vi.mock('@/features/travel/starMap/layers/sovLayer', () => ({
  loadSov: vi.fn(async () => ({
    values: new Map([[30000142, { name: 'Test Alliance' }]]),
  })),
}));
vi.mock('@/sde/jumpGraph', () => ({
  loadJumpGraph: vi.fn(async () => new Map([[30000142, [30000144]]])),
}));
vi.mock('@/sde/solarSystems', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/solarSystems')>()),
  loadSolarSystemsById: vi.fn(
    async () =>
      new Map([[30000144, { id: 30000144, name: 'Perimeter', security: 0.95, regionId: 1 }]])
  ),
}));
vi.mock('@/features/industry/marketData', () => ({
  loadSystemCostIndices: vi.fn(
    async (activity: string) => new Map([[30000142, activity === 'manufacturing' ? 0.0213 : 0.05]])
  ),
}));
vi.mock('@/features/places/regions', () => ({
  loadRegionName: vi.fn(async (id: number) => (id === 10000002 ? 'The Forge' : null)),
  loadSystemRegionId: vi.fn(async () => 10000002),
}));

import { useActiveCharacter } from '@/stores/activeCharacter';
import { db } from '@/db';
import { writeCached } from '@/esi/cache';
import { loadSystemActivity } from '@/features/route/routeSafetyData';
import { HOUR_MS } from '@/lib/age';
import { seedCharacter } from '@/test/seed';
import { useTimeFormat } from '@/lib/timeFormat';
import { useAvoidedSystems } from '@/features/route/avoidedSystems';
import { usePlayHours } from './systemInfo/playHours';
import { PlaceInfoDialog } from './PlaceInfoDialog';
import { registerEntityInfoNavigator } from '@/stores/entityInfoNavigator';

function renderPlace(id: number, onBack?: () => void, url = '/') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <PlaceInfoDialog id={id} onClose={vi.fn()} onBack={onBack} />
    </MemoryRouter>
  );
}

async function openTab(name: string) {
  await userEvent.click(await screen.findByRole('tab', { name }));
}

function activitySection(): HTMLElement {
  return screen.getByRole('heading', { name: 'Activity' }).closest('section')!;
}

beforeEach(() => {
  useActiveCharacter.setState({ activeCharacterId: 7, hydrated: true });
});

describe('PlaceInfoDialog', () => {
  it('shows a station, its system and region, and where to go', async () => {
    renderPlace(60003760);
    expect(
      await screen.findByRole('heading', { name: 'Jita IV - Moon 4 - Caldari Navy Assembly Plant' })
    ).toBeInTheDocument();
    expect(screen.getByText('Station')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Jita' })).toHaveAttribute(
      'href',
      expect.stringMatching(/30000142/)
    );
    expect(await screen.findByRole('link', { name: 'The Forge' })).toHaveAttribute(
      'href',
      '/?info=place-10000002'
    );
    expect(screen.getByRole('button', { name: /Set destination/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Your assets here' })).toBeNull();
  });

  it('links to the assets a Character holds at the station', async () => {
    await seedCharacter(7, 'Hauler');
    await writeCached(
      7,
      'assets',
      [
        {
          item_id: 1,
          type_id: 34,
          quantity: 5,
          location_id: 60003760,
          location_type: 'station',
          location_flag: 'Hangar',
        },
      ],
      Date.now()
    );
    try {
      renderPlace(60003760);
      expect(await screen.findByRole('link', { name: 'Your assets here' })).toHaveAttribute(
        'href',
        expect.stringContaining('60003760')
      );
    } finally {
      await db.esiCache.clear();
      await db.characters.clear();
    }
  });

  it('shows a structure the active Character can dock at', async () => {
    renderPlace(STRUCTURE);
    expect(
      await screen.findByRole('heading', { name: 'Perimeter - Tranquility Trading Tower' })
    ).toBeInTheDocument();
    expect(screen.getByText('Structure')).toBeInTheDocument();
  });

  it("says it can't read a structure the Character has no access to", async () => {
    useActiveCharacter.setState({ activeCharacterId: 8, hydrated: true });
    renderPlace(STRUCTURE);
    expect(await screen.findByText("Can't read this structure")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Set destination/ })).toBeNull();
  });

  it('shows a region by name, with no destination', async () => {
    renderPlace(10000002);
    expect(await screen.findByRole('heading', { name: 'The Forge' })).toBeInTheDocument();
    expect(screen.getByText('Region')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Set destination/ })).toBeNull();
  });

  it('says it cannot find a constellation or a solar system', async () => {
    renderPlace(20000020);
    expect(await screen.findByText("Can't find this place")).toBeInTheDocument();
  });

  it('shows a solar system: security, region, planets, stations and where to go', async () => {
    renderPlace(30000142);
    expect(await screen.findByRole('heading', { name: 'Jita' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'The Forge' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Set destination/ })).toBeInTheDocument();
    await openTab('Planets');
    expect(await screen.findByText('Barren 2 · Gas 1')).toBeInTheDocument();
    await openTab('Stations');
    expect(
      await screen.findByRole('link', { name: 'IV - Moon 4 - Caldari Navy Assembly Plant' })
    ).toHaveAttribute('href', '/?info=place-60003760');
    expect(await screen.findByRole('link', { name: 'Caldari Navy' })).toBeInTheDocument();
    expect(screen.getAllByText('1 · L4')).not.toHaveLength(0);
  });

  it('draws each planet in orbit order and groups the resources by planet type', async () => {
    const { loadPlanetSystems, loadPiPlanetRadius, loadPi } = await import('@/sde/loadSde');
    vi.mocked(loadPlanetSystems).mockResolvedValueOnce({
      '30000142': [40000001, 2016, 4, 40000002, 2016, 2],
    });
    vi.mocked(loadPiPlanetRadius).mockResolvedValueOnce({ '40000001': 2480 });
    vi.mocked(loadPi).mockResolvedValueOnce({
      raw: [{ typeID: 1, name: 'Base Metals', volume: 0.01, planetTypes: ['barren'] }],
      planetTypeByTypeId: { '2016': 'barren' },
    } as unknown as Awaited<ReturnType<typeof loadPi>>);
    renderPlace(30000142);
    await openTab('Planets');
    const strip = (await screen.findByText('Jita II Barren')).closest('ol')!;
    expect(within(strip).getAllByRole('listitem')[1]).toHaveTextContent('Jita IV Barren');
    expect(within(strip).getByText('4,960 km')).toBeInTheDocument();
    expect(screen.getByText('× 2')).toBeInTheDocument();
    expect(screen.getAllByText('Base Metals')).toHaveLength(1);
  });

  it('opens on the tab the address names, and falls back to Overview', async () => {
    const { unmount } = renderPlace(30000142, undefined, '/?info=place-30000142&infoTab=stations');
    expect(await screen.findByRole('tab', { name: 'Stations' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    unmount();
    renderPlace(30000142, undefined, '/?info=place-30000142&infoTab=nonsense');
    expect(await screen.findByRole('tab', { name: 'Overview' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  it('puts the picked tab in the address', async () => {
    const setTab = vi.fn();
    const unregister = registerEntityInfoNavigator({
      open: vi.fn(),
      close: vi.fn(),
      back: vi.fn(),
      setTab,
    });
    renderPlace(30000142);
    await openTab('PvP');
    expect(setTab).toHaveBeenLastCalledWith('pvp');
    await openTab('Overview');
    expect(setTab).toHaveBeenLastCalledWith(null);
    unregister();
  });

  it('says the planets failed to load, beside the counts, and tries again', async () => {
    const { loadPlanetSystems } = await import('@/sde/loadSde');
    vi.mocked(loadPlanetSystems).mockRejectedValueOnce(new Error('network'));
    renderPlace(30000142);
    await openTab('Planets');
    expect(await screen.findByText("Couldn't load the planets")).toBeInTheDocument();
    expect(screen.getByText('Barren 2 · Gas 1')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText("Couldn't load the planets")).toBeNull());
  });

  it('says the station agents failed to load, never that there are none', async () => {
    const { loadAgents } = await import('@/sde/agents');
    vi.mocked(loadAgents).mockRejectedValueOnce(new Error('network'));
    renderPlace(30000142);
    await openTab('Stations');
    expect(await screen.findByText("Couldn't load the station details")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByText('1 · L4')).not.toHaveLength(0);
  });

  it('says so when a system has no stations or planets', async () => {
    const { loadSystemStations } = await import('@/features/places/systemStations');
    const { loadPiSystemPlanets } = await import('@/sde/loadSde');
    vi.mocked(loadSystemStations).mockResolvedValueOnce(new Map());
    vi.mocked(loadPiSystemPlanets).mockResolvedValueOnce({});
    renderPlace(30000142);
    await openTab('Stations');
    expect(await screen.findByText('No NPC stations in this system.')).toBeInTheDocument();
    await openTab('Planets');
    expect(
      await screen.findByText('No planets for Planetary Industry in this system.')
    ).toBeInTheDocument();
  });

  it('shows the last hour from ESI and the last day from zKillboard', async () => {
    renderPlace(30000142);
    expect(await screen.findByText('412')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
    expect(await screen.findAllByText('24h: 1')).toHaveLength(2);
    expect(
      screen.getByRole('img', { name: /1 ship destroyed in the last 24 hours/ })
    ).toBeInTheDocument();
    const open = vi.fn();
    const unregister = registerEntityInfoNavigator({
      open,
      close: vi.fn(),
      back: vi.fn(),
      setTab: vi.fn(),
    });
    await openTab('PvP');
    await userEvent.click(await screen.findByRole('button', { name: /Merlin/ }));
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ kind: 'killmail', id: 11 }));
    unregister();
  });

  it('marks the day counts as a minimum when the kill list was too long to read in full', async () => {
    const { loadSystemRecentKills } = await import('@/features/travel/routeKillsData');
    const read = await loadSystemRecentKills(30000142);
    vi.mocked(loadSystemRecentKills).mockResolvedValueOnce({
      ...read,
      capped: true,
    } as typeof read);
    renderPlace(30000142);
    expect(await screen.findAllByText('24h: 1+')).toHaveLength(2);
    expect(screen.getByText(/the oldest hours may be missing/)).toBeInTheDocument();
  });

  it('shows no data age beside Last hour while the feed is within its refresh window', async () => {
    renderPlace(30000142);
    expect(await screen.findByText('412')).toBeInTheDocument();
    expect(activitySection().querySelector('time')).toBeNull();
  });

  it('shows how old the last-hour numbers are once the cached feed is stale', async () => {
    const fresh = vi.mocked(loadSystemActivity).getMockImplementation()!;
    vi.mocked(loadSystemActivity).mockImplementation(async () => ({
      ...(await fresh()),
      fetchedAt: new Date(Date.now() - 3 * HOUR_MS),
    }));
    try {
      renderPlace(30000142);
      expect(await screen.findByText('412')).toBeInTheDocument();
      expect(activitySection().querySelector('time')).toHaveTextContent('3h ago');
      const neighbours = screen.getByRole('heading', { name: 'Neighbours' }).closest('section')!;
      expect(neighbours.querySelector('time')).toHaveTextContent('3h ago');
    } finally {
      vi.mocked(loadSystemActivity).mockImplementation(fresh);
    }
  });

  it('lists the neighbouring systems with their last-hour ship kills', async () => {
    renderPlace(30000142);
    expect(await screen.findByRole('link', { name: 'Perimeter' })).toHaveAttribute(
      'href',
      '/?info=place-30000144'
    );
    expect(await screen.findByText('7 kills')).toBeInTheDocument();
  });

  it('shows the cost indices of the system', async () => {
    renderPlace(30000142);
    expect(await screen.findByText('2.13%')).toBeInTheDocument();
    expect(screen.getByText('Not in highsec')).toBeInTheDocument();
  });

  it('keeps the rest of the system when zKillboard is unavailable', async () => {
    const { loadSystemRecentKills } = await import('@/features/travel/routeKillsData');
    vi.mocked(loadSystemRecentKills).mockResolvedValueOnce({ ok: false, reason: 'rate-limited' });
    renderPlace(30000142);
    expect(await screen.findByText('412')).toBeInTheDocument();
    expect(await screen.findAllByText(/zKillboard is rate-limiting requests/)).not.toHaveLength(0);
    expect(await screen.findByRole('link', { name: 'Perimeter' })).toBeInTheDocument();
  });

  it('says once that zKillboard is unavailable when both its reads fail', async () => {
    const { loadSystemRecentKills } = await import('@/features/travel/routeKillsData');
    const { fetchSystemStats } = await import('@/lib/zkillboard');
    const kills = vi.mocked(loadSystemRecentKills);
    const answer = kills.getMockImplementation()!;
    kills.mockImplementation(async () => ({ ok: false, reason: 'rate-limited' }));
    vi.mocked(fetchSystemStats).mockResolvedValueOnce({ ok: false, reason: 'rate-limited' });
    try {
      renderPlace(30000142, undefined, '/?infoTab=pvp');
      expect(await screen.findAllByText(/zKillboard is rate-limiting requests/)).toHaveLength(1);
      kills.mockImplementation(answer);
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByRole('button', { name: /Merlin/ })).toBeInTheDocument();
      expect(await screen.findByText('43%')).toBeInTheDocument();
    } finally {
      kills.mockImplementation(answer);
    }
  });

  it('filters the stations by service and trims the system name from each', async () => {
    renderPlace(30000142);
    await openTab('Stations');
    await screen.findByRole('link', { name: 'V - Moon 2 - Hyasyoda Refinery' });
    expect(screen.getByRole('button', { name: /Insurance/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /Repair/ }));
    expect(screen.queryByRole('link', { name: 'V - Moon 2 - Hyasyoda Refinery' })).toBeNull();
    expect(
      screen.getByRole('link', { name: 'IV - Moon 4 - Caldari Navy Assembly Plant' })
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Fitting/ }));
    expect(screen.getByText('No station here has all of these.')).toBeInTheDocument();
  });

  it('shows the PvP profile and the activity patterns from zKillboard', async () => {
    renderPlace(30000142);
    await openTab('PvP');
    expect(await screen.findByText('1,575')).toBeInTheDocument();
    expect(screen.getByText('797')).toBeInTheDocument();
    expect(screen.getByText('43%')).toBeInTheDocument();
    expect(screen.getByText('2.1')).toBeInTheDocument();
    expect(
      await screen.findByRole('img', {
        name: /276 ships destroyed, by weekday and hour in local time/,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /8,770 ships destroyed in the last 12 months/ })
    ).toBeInTheDocument();
  });

  it('lists who killed here last week and where, without weapons or empty lists', async () => {
    renderPlace(30000142);
    await openTab('PvP');
    const column = async (name: string) =>
      within((await screen.findByRole('heading', { name })).parentElement!);
    const ships = await column('Attacker ships');
    expect(ships.getByRole('link', { name: 'Merlin' })).toHaveAttribute('href', '/?info=type-603');
    expect(ships.getByText('259 kills')).toBeInTheDocument();
    expect(ships.queryByText('Mjolnir Light Missile')).toBeNull();
    const corps = await column('Attacker corps');
    expect(corps.getByRole('link', { name: 'Red Lantern Raiders' })).toHaveAttribute(
      'href',
      '/?info=corporation-98000001'
    );
    const locations = await column('Kill locations');
    expect(locations.getByText('Stargate (Gate 1)')).toBeInTheDocument();
    expect(locations.getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByRole('heading', { name: 'Attacker alliances' })).toBeNull();
  });

  it('changes all the lists with one time window control', async () => {
    renderPlace(30000142);
    await openTab('PvP');
    const picker = within(await screen.findByRole('group', { name: 'Time window' }));
    expect(picker.getByRole('button', { name: '7d' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('heading', { name: 'Kill locations' })).toBeInTheDocument();
    await userEvent.click(picker.getByRole('button', { name: '1h' }));
    expect(await screen.findByText('Jita Gate')).toBeInTheDocument();
    expect(screen.queryByText('Stargate (Gate 1)')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Attacker corps' })).toBeNull();
  });

  it('says so when nobody was killed here in the window', async () => {
    const { fetchSystemStats } = await import('@/lib/zkillboard');
    const read = await fetchSystemStats(30000142);
    if (!read.ok) throw new Error('expected stats');
    vi.mocked(fetchSystemStats).mockResolvedValueOnce({
      ok: true,
      value: { ...read.value, topLists: { ships: [], corporations: [], locations: [] } },
    });
    renderPlace(30000142);
    await openTab('PvP');
    expect(await screen.findByText('No kills in this time.')).toBeInTheDocument();
  });

  it('marks your play hours and says how much of the PvP falls in them', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/Chicago';
    try {
      await usePlayHours.getState().setValue({ start: 19, end: 23 });
      renderPlace(30000142);
      await openTab('PvP');
      expect(await screen.findByText('07:00 PM–11:00 PM')).toBeInTheDocument();
      expect(screen.getByText('4% of kills')).toBeInTheDocument();
      expect(screen.getByText('Busiest Sun 05:00 PM')).toBeInTheDocument();
      expect(
        screen.getByRole('img', { name: /by weekday and hour in local time. 4% in your hours/ })
      ).toBeInTheDocument();
    } finally {
      process.env.TZ = zone;
      await usePlayHours.getState().setValue(null);
    }
  });

  it('remembers the play hours picked last time', async () => {
    await db.settings.put({ key: 'sync.playHours', value: { start: 19, end: 23 } });
    usePlayHours.setState({ value: null, hydrated: false });
    try {
      renderPlace(30000142);
      await openTab('PvP');
      expect(await screen.findByText(/% of kills/)).toBeInTheDocument();
      expect(screen.queryByText('not set')).not.toBeInTheDocument();
    } finally {
      await usePlayHours.getState().setValue(null);
    }
  });

  it('sets and clears play hours from the chart', async () => {
    renderPlace(30000142);
    await openTab('PvP');
    expect(await screen.findByText('not set')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit play hours' }));
    await userEvent.selectOptions(screen.getByLabelText('From'), '19');
    expect(screen.queryByText(/% of kills/)).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('To'), '23');
    expect(screen.getByText(/% of kills/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByText('not set')).toBeInTheDocument();
  });

  it('shows the chart and your play hours in EVE time under EVE time', async () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/Chicago';
    await useTimeFormat.getState().setValue('eve');
    await usePlayHours.getState().setValue({ start: 19, end: 23 });
    try {
      renderPlace(30000142);
      await openTab('PvP');
      expect(
        await screen.findByRole('img', {
          name: /276 ships destroyed, by weekday and hour in EVE time/,
        })
      ).toBeInTheDocument();
      expect(screen.getByText('01:00–05:00')).toBeInTheDocument();
    } finally {
      process.env.TZ = zone;
      await useTimeFormat.getState().setValue('local');
      await usePlayHours.getState().setValue(null);
    }
  });

  it('lists the structures you know in this system, apart from the NPC stations', async () => {
    renderPlace(30000142);
    await openTab('Stations');
    expect(await screen.findByText('Known structures')).toBeInTheDocument();
    expect(screen.getByText('NPC stations')).toBeInTheDocument();
    expect(screen.getByText('Keepstar of Trade')).toBeInTheDocument();
    expect(screen.queryByText(/Elsewhere/)).not.toBeInTheDocument();
  });

  it('names the constellation and who holds the system', async () => {
    renderPlace(30000142);
    expect(await screen.findByText(/Ameinaka/)).toBeInTheDocument();
    expect(await screen.findByText(/Held by Test Alliance/)).toBeInTheDocument();
  });

  it('keeps View route, Show on map and Avoid in the title bar menu, and says when avoided', async () => {
    renderPlace(30000142);
    await userEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { name: 'View route' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Show on map' })).toBeInTheDocument();
    const avoid = screen.getByRole('menuitemcheckbox', { name: 'Avoid' });
    expect(avoid).not.toBeChecked();
    expect(screen.queryByText('Avoided')).toBeNull();
    try {
      await userEvent.click(avoid);
      expect(await screen.findByText('Avoided')).toBeInTheDocument();
    } finally {
      await useAvoidedSystems.getState().setValue([]);
    }
  });

  it('returns to the place it replaced with the Back arrow', async () => {
    const onBack = vi.fn();
    renderPlace(30000142, onBack);
    await userEvent.click(await screen.findByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("says when a system's stations fail to load, with a retry", async () => {
    const { loadSystemStations } = await import('@/features/places/systemStations');
    vi.mocked(loadSystemStations).mockRejectedValueOnce(new Error('network'));
    renderPlace(30000142);
    await openTab('Stations');
    expect(await screen.findByText("Couldn't load the stations")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it("shows a station's owner, services and agents", async () => {
    renderPlace(60003760);
    expect(await screen.findByRole('link', { name: 'Caldari Navy' })).toBeInTheDocument();
    expect(screen.getByText('Clone bay')).toBeInTheDocument();
    expect(await screen.findByText('Aariro Iskami · Level 4 Security')).toBeInTheDocument();
  });

  it('says a structure read failed, not that the Character has no access', async () => {
    const { loadStructureName } = await import('@/features/character/structures');
    vi.mocked(loadStructureName).mockRejectedValueOnce(new Error('network'));
    renderPlace(STRUCTURE);
    expect(await screen.findByText('Couldn’t load this place')).toBeInTheDocument();
    expect(screen.queryByText("Can't read this structure")).toBeNull();
  });
});
