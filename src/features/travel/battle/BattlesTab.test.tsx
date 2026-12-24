import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, type To } from 'react-router-dom';
import '@/i18n';
import type { RecentKill } from '@/engine/route/recentKills';
import { TooltipProvider } from '@/components/ui';
import { MINUTE_MS } from '@/lib/age';
import { configureClipboard } from '@/lib/clipboard';
import { LocationProbe } from '@/test/LocationProbe';

const TAMA = { id: 30002813, name: 'Tama', security: 0.3, regionId: 10000033 };
const START = Date.UTC(2026, 11, 22, 21, 4);
const [RED, BLUE, GREEN, FOURTH] = [99000001, 99000002, 99000003, 98000004];
const NAMES = new Map([
  [RED, 'Northwind Compact'],
  [BLUE, 'Ironwake Pact'],
  [GREEN, 'Coldwater Syndicate'],
  [FOURTH, 'Dusk Cartography'],
]);

const mocks = vi.hoisted(() => ({
  stored: vi.fn(),
  related: vi.fn(),
  detail: vi.fn(),
  fightList: vi.fn(),
}));
vi.mock('@/lib/fetchWithTimeout', () => ({ fetchWithTimeout: mocks.fightList }));
vi.mock('@/esi/endpoints', async (original) => ({
  ...(await original<typeof import('@/esi/endpoints')>()),
  postUniverseIds: async () => ({}),
}));
vi.mock('../killStore', () => ({ readStoredKillsBetween: mocks.stored }));
vi.mock('@/lib/zkillboardRelated', () => ({ fetchRelatedKills: mocks.related }));
vi.mock('../pilotKillmailFit', () => ({ loadKillmailDetail: mocks.detail }));
vi.mock('@/sde/solarSystems', () => ({
  lookupSolarSystemByName: async (name: string) => (name === 'Tama' ? TAMA : null),
  lookupSolarSystem: async (id: number) => (id === TAMA.id ? TAMA : null),
  loadSolarSystemsById: async () => new Map([[TAMA.id, TAMA]]),
  loadSolarSystemsByName: async () => new Map([['tama', TAMA]]),
}));
vi.mock('@/features/route/useSolarSystems', () => ({
  useSolarSystemList: () => ({ systems: [TAMA], failed: false, retry: () => {} }),
}));
vi.mock('@/features/places', () => ({ loadRegionName: async () => 'The Citadel' }));
vi.mock('@/features/character/names', () => ({
  resolveNames: async (ids: number[]) =>
    new Map(ids.map((id) => [id, NAMES.get(id) ?? `Pilot ${id}`])),
}));
vi.mock('../useTypeLabel', () => ({
  useTypeLabel: () => (id: number) => (id === 670 ? 'Capsule' : 'Eagle'),
}));

const { BattlesTab } = await import('./BattlesTab');
const { useBattleView } = await import('./battleView');

let nextId = 1;
const party = (group: number) =>
  group === FOURTH ? { corporationId: group } : { corporationId: group + 500, allianceId: group };
function kill(victim: number, attacker: number, pilots: number, value: number): RecentKill {
  const id = nextId++;
  return {
    killmailId: id,
    hash: `h${id}`,
    time: START + (id % 10) * MINUTE_MS,
    locationId: null,
    value,
    victim: { characterId: victim * 100, shipTypeId: 12011, allianceId: null, ...party(victim) },
    attackers: Array.from({ length: pilots }, (_, i) => ({
      characterId: attacker * 100 + i,
      ...party(attacker),
    })),
  };
}
const twoWay = () => [kill(BLUE, RED, 6, 900e6), kill(RED, BLUE, 5, 200e6)];
const fourWay = () => {
  const sizes = [
    [RED, 8],
    [BLUE, 7],
    [GREEN, 6],
    [FOURTH, 5],
  ] as const;
  return sizes.flatMap(([victim]) =>
    sizes
      .filter(([group]) => group !== victim)
      .map(([attacker, pilots]) => kill(victim, attacker, pilots, 10e6))
  );
};

const stored = (kills: RecentKill[]) => ({ kills, readAt: Date.now() });

const LINK = '/travel/battles/Tama/2026-12-22-2104';
function show(path: To = LINK) {
  return render(
    <TooltipProvider>
      <MemoryRouter initialEntries={[path]}>
        <BattlesTab tabBar={null} tabsId="travel" />
        <LocationProbe />
      </MemoryRouter>
    </TooltipProvider>
  );
}
const heading = () => screen.findByRole('heading', { name: /Battle in Tama/ });
const legend = () =>
  screen.getAllByRole('img', { name: /^Side / }).map((mark) => mark.closest('li, h3'));

beforeEach(() => {
  nextId = 1;
  mocks.stored.mockReset().mockResolvedValue(stored(twoWay()));
  mocks.related.mockReset().mockResolvedValue([]);
  mocks.detail.mockReset();
  useBattleView.setState({ value: 'ship', hydrated: true });
  mocks.fightList.mockReset().mockResolvedValue(new Response(null, { status: 404 }));
});

describe('a battle report', () => {
  it('shows where, when, who and the ISK lost from its link alone', async () => {
    show();
    await screen.findByText('ISK destroyed');
    expect(await heading()).toBeInTheDocument();
    expect(screen.getByText(/The Citadel · .*EVE time/)).toBeInTheDocument();
    expect(screen.getByText('1.1B')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'ANorthwind Compact',
      'BIronwake Pact',
    ]);
    expect(mocks.related).not.toHaveBeenCalled();
  });

  it('opens each loss as a killmail over the report', async () => {
    show();
    const row = await screen.findByRole('link', { name: /Eagle.*Ironwake Pact.*900M/ });
    expect(row).toHaveAttribute('href', `${LINK}?info=killmail-1-h1`);
  });

  it('opens a corporation or alliance to its pilots, their ships and the killmails they lost', async () => {
    const [win, loss] = twoWay();
    const attackers = win!.attackers.map((attacker, i) => ({
      ...attacker,
      shipTypeId: 12011,
      ...(i === 2 ? { finalBlow: true } : {}),
    }));
    mocks.stored.mockResolvedValue(stored([{ ...win!, attackers }, loss!]));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Pilot' }));
    const toggle = await screen.findByRole('button', { name: 'Pilots of Northwind Compact' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const rowOf = async (pilot: number) =>
      (await screen.findByRole('link', { name: `Pilot ${pilot}` })).closest('li')!;
    await userEvent.click(toggle);

    const ace = await rowOf(RED * 100 + 2);
    expect(ace).toHaveTextContent('1 kill · 1 final blow');
    expect(within(ace).getByRole('link', { name: 'Eagle' })).toBeInTheDocument();
    const victim = await rowOf(RED * 100);
    expect(within(victim).getByRole('link', { name: /Eagle.*Lost 200M/ })).toHaveAttribute(
      'href',
      `${LINK}?info=killmail-${loss!.killmailId}-${loss!.hash}`
    );

    await userEvent.click(screen.getByText('6 pilots · 1 lost'));
    expect(screen.queryByRole('link', { name: `Pilot ${RED * 100}` })).not.toBeInTheDocument();
  });

  it('groups a side by hull, and opens a hull to who flew it', async () => {
    const [win, loss] = twoWay();
    const attackers = win!.attackers.map((attacker, i) => ({
      ...attacker,
      shipTypeId: 12011,
      ...(i === 2 ? { finalBlow: true } : {}),
    }));
    mocks.stored.mockResolvedValue(stored([{ ...win!, attackers }, loss!]));
    show();
    const [toggle] = await screen.findAllByRole('button', { name: 'Pilots of Eagle' });
    const row = toggle!.closest('li')!;
    expect(row).toHaveTextContent('Eagle6 flown1 lost61200M');
    await userEvent.click(toggle!);
    const ace = (await within(row).findByRole('link', { name: `Pilot ${RED * 100 + 2}` })).closest(
      'li'
    )!;
    expect(ace).toHaveTextContent('1 final blow');
    expect(within(row).getByRole('link', { name: /Eagle.*Lost 200M/ })).toBeInTheDocument();
  });

  it('narrows a side to one of its groups from its chip, and back', async () => {
    const together = kill(BLUE, RED, 3, 1e6);
    mocks.stored.mockResolvedValue(
      stored([
        {
          ...together,
          attackers: [...together.attackers, { characterId: 7, ...party(GREEN) }],
        },
        kill(RED, BLUE, 2, 1e6),
      ])
    );
    show();
    const chip = await screen.findByRole('button', { name: /Coldwater Syndicate/ });
    await userEvent.click(chip);
    expect(chip).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Pilot' }));
    expect(screen.queryByRole('button', { name: 'Pilots of Northwind Compact' })).toBeNull();
    await userEvent.click(chip);
    expect(screen.getByRole('button', { name: 'Pilots of Northwind Compact' })).toBeInTheDocument();
  });

  it('asks zKillboard when the kill store has no such fight', async () => {
    mocks.stored.mockResolvedValue(null);
    mocks.related.mockResolvedValue(twoWay());
    show();
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
  });

  it('keeps the three biggest of four sides, and opens Others to list the fourth', async () => {
    mocks.stored.mockResolvedValue(stored(fourWay()));
    show();
    const others = await screen.findByRole('button', { name: 'Others' });
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(screen.queryByRole('link', { name: 'Dusk Cartography' })).not.toBeInTheDocument();
    await userEvent.click(others);
    const row = screen.getByRole('link', { name: 'Dusk Cartography' }).closest('li')!;
    expect(row).toHaveTextContent('3 ships');
    expect(row).toHaveTextContent('30M');
  });

  it('moves a group from Others into a side, and shares that in a short link', async () => {
    mocks.stored.mockResolvedValue(stored(fourWay()));
    const copied = vi.fn(async () => {});
    configureClipboard(copied);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit sides' }));
    const dialog = screen.getByRole('dialog');
    const choices = within(dialog).getByRole('group', { name: 'Side for Dusk Cartography' });
    await userEvent.click(within(choices).getByRole('button', { name: 'C' }));
    expect(within(dialog).getByText('Moved')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apply' }));
    expect(await screen.findByText('Sides edited')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Others' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Share' }));
    await waitFor(() => expect(copied).toHaveBeenCalledTimes(1));
    expect(copied).toHaveBeenCalledWith(
      `${window.location.origin}/battle/Tama/2026-12-22-2104?sides=${RED}_${BLUE}_${FOURTH}.${GREEN}`
    );
    configureClipboard(null);

    await userEvent.click(screen.getByRole('button', { name: 'Show original' }));
    expect(await screen.findByRole('button', { name: 'Others' })).toBeInTheDocument();
    expect(screen.queryByText('Sides edited')).not.toBeInTheDocument();
  });

  it('keeps a live report through a failed re-read, and adds who joined on the next', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: START + 12 * MINUTE_MS });
    try {
      show();
      expect(await screen.findByText('Still going')).toBeInTheDocument();
      mocks.stored.mockResolvedValue(null);
      mocks.related.mockResolvedValue(null);
      await act(() => vi.advanceTimersByTimeAsync(6 * MINUTE_MS));
      expect(screen.getByText('1.1B')).toBeInTheDocument();
      mocks.stored.mockResolvedValue(stored([...twoWay(), kill(GREEN, RED, 6, 3e9)]));
      await act(() => vi.advanceTimersByTimeAsync(6 * MINUTE_MS));
      expect(await screen.findByText('4.1B')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('will not apply a side with nobody on it', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit sides' }));
    const dialog = screen.getByRole('dialog');
    const choices = within(dialog).getByRole('group', { name: 'Side for Ironwake Pact' });
    await userEvent.click(within(choices).getByRole('button', { name: 'A' }));
    expect(within(dialog).getByRole('button', { name: 'Apply' })).toBeDisabled();
    expect(within(dialog).getAllByText('Give every side at least one group.')).not.toHaveLength(0);
  });

  it('ignores edited sides that name nobody in the fight', async () => {
    show(`${LINK}?sides=5_6`);
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
    expect(screen.queryByText('Sides edited')).not.toBeInTheDocument();
    expect(legend()).toHaveLength(6);
  });

  it('says so when there was no fight, no such system, or nothing answered', async () => {
    mocks.stored.mockResolvedValue(stored([]));
    const { unmount } = show();
    expect(await screen.findByText('No fight found here')).toBeInTheDocument();
    unmount();

    const other = show('/travel/battles/Tamma/2026-12-22-2104');
    expect(await screen.findByText('No system by that name')).toBeInTheDocument();
    other.unmount();

    mocks.related.mockResolvedValue(null);
    show();
    expect(await screen.findByText("This battle couldn't be read")).toBeInTheDocument();
    mocks.related.mockResolvedValue(twoWay());
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
  });
});

describe('opening a battle from a kill link', () => {
  const open = async (text: string) => {
    await userEvent.type(screen.getByRole('combobox'), text);
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
  };

  it('goes to the report for that kill', async () => {
    mocks.detail.mockResolvedValue({ systemId: TAMA.id, time: new Date(START).toISOString() });
    show('/travel/battles');
    await open('https://zkillboard.com/kill/123/');
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
    expect(mocks.detail).toHaveBeenCalledWith({ killmailId: 123 });
  });

  it('goes to the biggest fight in the hour of a zKillboard related kills link', async () => {
    const gank = { ...kill(FOURTH, GREEN, 3, 5e9), time: START };
    const brawl = [20, 22, 25].map((minute) => ({
      ...kill(BLUE, RED, 6, 1e8),
      time: START + minute * MINUTE_MS,
    }));
    mocks.stored.mockResolvedValue(stored([gank, ...brawl]));
    show('/travel/battles');
    await open('https://zkillboard.com/related/30002813/202612222100/');
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
    expect(screen.getAllByText('300M')).not.toHaveLength(0);
    expect(screen.queryByText('5B')).not.toBeInTheDocument();
    expect(mocks.detail).not.toHaveBeenCalled();
  });

  it('opens a link pasted anywhere in the app, and says when it cannot', async () => {
    const pasted = {
      pathname: '/travel/battles',
      state: { battleLinkText: 'https://zkillboard.com/kill/123/' },
    };
    mocks.detail.mockResolvedValueOnce(null);
    const { unmount } = show(pasted);
    expect(await screen.findByText(/couldn't be read/)).toBeInTheDocument();
    mocks.detail.mockResolvedValue({ systemId: TAMA.id, time: new Date(START).toISOString() });
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
    unmount();

    show(pasted);
    expect(await screen.findByText('ISK destroyed')).toBeInTheDocument();
  });

  it('opens the no-fight page for a related link to a quiet hour', async () => {
    mocks.stored.mockResolvedValue(stored([]));
    show('/travel/battles');
    await open('https://zkillboard.com/related/30002813/202612222100/');
    expect(await screen.findByText('No fight found here')).toBeInTheDocument();
  });

  it('explains a link it cannot use, and a broken battle link', async () => {
    mocks.detail.mockResolvedValue(null);
    show('/travel/battles/Tama/yesterday');
    expect(screen.getByText(/battle link isn't complete/)).toBeInTheDocument();
    await userEvent.clear(screen.getByRole('combobox'));
    await open('zkillboard.com/kill/5');
    expect(await screen.findByText(/couldn't be read/)).toBeInTheDocument();
  });
});

describe('finding a fight without a link', () => {
  const rowLink = () => screen.findByRole('link', { name: /Tama.*Northwind Compact.*1\.1B/ });

  it('lists a system’s fights by its name', async () => {
    const now = Date.now();
    mocks.stored.mockResolvedValue(stored(twoWay().map((entry) => ({ ...entry, time: now }))));
    show('/travel/battles?q=tama');
    expect(await rowLink()).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/travel\/battles\/Tama\//)
    );
  });

  it('shows no lists, and no error, before the fight list exists', async () => {
    show('/travel/battles');
    await waitFor(() => expect(mocks.fightList).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByText('Loading fights')).not.toBeInTheDocument());
    expect(screen.queryByText("Fights couldn't be read")).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Happening now' })).not.toBeInTheDocument();
  });

  it('suggests systems as the name is typed', async () => {
    show('/travel/battles');
    await userEvent.type(screen.getByRole('combobox'), 'ta');
    await userEvent.click(await screen.findByRole('option', { name: /Tama/ }));
    expect(await screen.findByRole('heading', { name: 'Fights · Tama' })).toBeInTheDocument();
  });

  it('says so when nothing has the name', async () => {
    show('/travel/battles');
    await userEvent.type(screen.getByRole('combobox'), 'Nobody');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText(/Nothing matches “Nobody”/)).toBeInTheDocument();
  });

  it('shows what is being fought now and the biggest fights', async () => {
    const now = Date.now();
    const list = {
      completeAt: now,
      fights: [
        {
          systemId: TAMA.id,
          at: now,
          from: now - 10 * MINUTE_MS,
          to: now,
          ships: 8,
          pods: 1,
          isk: 1.1e9,
          pilots: 12,
          groups: [[RED, 1, 7]],
        },
      ],
    };
    mocks.fightList.mockImplementation(async () => Response.json(list));
    show('/travel/battles');
    expect(await screen.findByRole('heading', { name: 'Happening now' })).toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: /Tama.*Northwind Compact/ })).toHaveLength(2);
  });
});
