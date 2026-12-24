import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { buildStarMapModel } from '@/engine/starMap/model';
import type { NearbyKill } from '@/engine/losses/killStory';
import type { KillmailDetail } from '@/lib/zkillboard';

const mocks = vi.hoisted(() => ({
  fetchRelatedKills: vi.fn(),
  openKillmail: vi.fn(),
  onUnavailableOnAir: vi.fn(),
  isStreamMode: vi.fn(() => false),
}));
vi.mock('@/lib/zkillboardRelated', () => ({
  fetchRelatedKills: mocks.fetchRelatedKills,
  relatedKillsUrl: () => 'https://zkillboard.com/related/1/202612240100/',
}));
vi.mock('@/stores/entityInfoNavigator', () => ({ openKillmail: mocks.openKillmail }));
vi.mock('@/lib/streamMode', () => ({ isStreamMode: mocks.isStreamMode }));

const TAMA = 30002813;
const KEDAMA = 30045346;
const NOURVUKAIEN = 30001376;
const J_SPACE = 31000005;
const mapOf = (nextDoor: number[]) =>
  buildStarMapModel(
    {
      size: 100,
      systems: [TAMA, 0, 0, 1, KEDAMA, 50, 50, 1, NOURVUKAIEN, 90, 10, 1],
      regions: { 1: 'The Citadel' },
      constellations: { 1: 'Isoma' },
    },
    [
      { id: TAMA, name: 'Tama', security: 0.3, regionId: 1 },
      { id: KEDAMA, name: 'Kedama', security: 0.2, regionId: 1 },
      { id: NOURVUKAIEN, name: 'Nourvukaien', security: 0.8, regionId: 1 },
    ],
    { [TAMA]: nextDoor, ...Object.fromEntries(nextDoor.map((id) => [id, [TAMA]])) }
  );
const oneNeighbour = mapOf([KEDAMA]);
let current = oneNeighbour;
vi.mock('./starMap/useStarMapModel', () => ({
  useStarMapModel: () => ({ status: 'ready', data: current, retry: vi.fn() }),
}));

const { KillStory } = await import('./KillStory');
const { killStorySubject } = await import('./useKillStory');

const TIME = Date.UTC(2026, 11, 24, 1, 43);
const nearby = (killmailId: number, more: Partial<NearbyKill> = {}): NearbyKill => ({
  killmailId,
  hash: `h${killmailId}`,
  time: TIME + killmailId * 60_000,
  systemId: TAMA,
  victim: { characterId: killmailId, shipTypeId: 621, corporationId: null },
  victimName: `Pilot ${killmailId}`,
  attackerIds: [900],
  locationName: null,
  ...more,
});
const detailIn = (systemId: number): KillmailDetail => ({
  time: new Date(TIME).toISOString(),
  systemId,
  victim: { ship_type_id: 638 },
  victimParty: { characterId: 77, corporationId: 98000101, shipTypeId: 638 },
  finalBlow: null,
  attackers: [{ characterId: 900 }],
});

function show(systemId = TAMA) {
  return render(
    <MemoryRouter>
      <KillStory
        subject={killStorySubject(50, detailIn(systemId))!}
        onUnavailableOnAir={mocks.onUnavailableOnAir}
        report={{ shown: [], more: 0, total: 1, names: new Map([[77, 'Vale Orin']]), place: null }}
        typeLabel={(id) => (id === 638 ? 'Raven' : 'Caracal')}
      />
    </MemoryRouter>
  );
}
const rows = () => within(screen.getByRole('list')).getAllByRole('listitem');

describe('KillStory', () => {
  beforeEach(() => {
    mocks.fetchRelatedKills.mockReset();
    mocks.openKillmail.mockReset();
    mocks.onUnavailableOnAir.mockReset();
  });
  afterEach(() => {
    mocks.isStreamMode.mockReturnValue(false);
    current = oneNeighbour;
  });

  it('shows this kill among the ones around it, with the count, value and map', async () => {
    mocks.fetchRelatedKills.mockImplementation(async (id: number) =>
      id === TAMA
        ? [
            nearby(2),
            nearby(50, {
              time: TIME,
              victim: { characterId: 77, shipTypeId: 638, corporationId: null },
              victimName: null,
            }),
          ]
        : [nearby(5, { systemId: KEDAMA, attackerIds: [3] })]
    );
    show();
    expect(await screen.findByText('3 kills')).toBeInTheDocument();
    expect(screen.getByText(/Tama and one jump out/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open battle report' })).toHaveAttribute(
      'href',
      expect.stringMatching(/^\/travel\/battles\/Tama\/\d{4}-\d{2}-\d{2}-\d{4}$/)
    );
    const [here, sameGang, nextDoor] = rows();
    expect(here).toHaveTextContent(/Raven.*This kill.*Vale Orin/);
    expect(within(here!).queryByRole('button')).not.toBeInTheDocument();
    expect(sameGang).toHaveTextContent(/\+2m.*Caracal.*Same attackers.*Pilot 2/);
    expect(nextDoor).toHaveTextContent(/Pilot 5 · Kedama/);
    const map = screen.getByRole('img', { name: /Map of Tama/ });
    expect(within(map).getByText('2')).toBeInTheDocument();
    expect(within(map).getByText('Kedama')).toBeInTheDocument();
  });

  it('opens another kill from its row', async () => {
    mocks.fetchRelatedKills.mockImplementation(async (id: number) =>
      id === TAMA ? [nearby(2)] : []
    );
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Pilot 2/ }));
    expect(mocks.openKillmail).toHaveBeenCalledWith(2, { hash: 'h2' });
  });

  it('claims only this system when a neighbour could not be read', async () => {
    mocks.fetchRelatedKills.mockImplementation(async (id: number) =>
      id === TAMA ? [nearby(2)] : null
    );
    show();
    expect(await screen.findByText('2 kills')).toBeInTheDocument();
    await waitFor(() => expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/^Tama, an hour either side/)).toBeInTheDocument();
    expect(screen.getByText('Kedama').closest('g')).toHaveClass('opacity-50');
  });

  it('keeps the map, with a retry, when zKillboard does not answer', async () => {
    mocks.fetchRelatedKills.mockResolvedValue(null);
    show();
    expect(await screen.findByText(/couldn't be read from zKillboard/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Map of Tama/ })).toBeInTheDocument();
    expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(1);
    mocks.fetchRelatedKills.mockResolvedValue([]);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1 kill')).toBeInTheDocument();
  });

  it('hands over to the killmail on air when zKillboard does not answer', async () => {
    mocks.isStreamMode.mockReturnValue(true);
    mocks.fetchRelatedKills.mockResolvedValue(null);
    show();
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Kills nearby' })).not.toBeInTheDocument()
    );
    expect(mocks.onUnavailableOnAir).toHaveBeenCalled();
    expect(screen.queryByText(/zKillboard/)).not.toBeInTheDocument();
  });

  it('asks for no further system once the killmail is closed', async () => {
    mocks.fetchRelatedKills.mockImplementation(
      (id: number) =>
        new Promise((resolve) => {
          if (id === TAMA) resolve([]);
          else finishNeighbour = () => resolve([]);
        })
    );
    let finishNeighbour = () => {};
    current = mapOf([KEDAMA, NOURVUKAIEN]);
    const { unmount } = show();
    await waitFor(() => expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(2));
    unmount();
    finishNeighbour();
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(2);
  });

  it('lists the kills without a map in wormhole space, and asks for no neighbour', async () => {
    mocks.fetchRelatedKills.mockResolvedValue([nearby(2, { systemId: J_SPACE })]);
    show(J_SPACE);
    expect(await screen.findByText('2 kills')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Map of/ })).not.toBeInTheDocument();
    expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(1);
  });

  it('lists the closest seven and says how many are left out', async () => {
    mocks.fetchRelatedKills.mockImplementation(async (id: number) =>
      id === TAMA ? Array.from({ length: 9 }, (_, i) => nearby(i + 1)) : []
    );
    show();
    expect(await screen.findByText('10 kills')).toBeInTheDocument();
    expect(rows()).toHaveLength(7);
    expect(screen.getByText(/3 more kills not listed/)).toBeInTheDocument();
  });
});
