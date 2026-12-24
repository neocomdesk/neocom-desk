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
const J_SPACE = 31000005;
const model = buildStarMapModel(
  {
    size: 100,
    systems: [TAMA, 0, 0, 1, KEDAMA, 50, 50, 1],
    regions: { 1: 'The Citadel' },
    constellations: { 1: 'Isoma' },
  },
  [
    { id: TAMA, name: 'Tama', security: 0.3, regionId: 1 },
    { id: KEDAMA, name: 'Kedama', security: 0.2, regionId: 1 },
  ],
  { [TAMA]: [KEDAMA], [KEDAMA]: [TAMA] }
);
vi.mock('./starMap/useStarMapModel', () => ({
  useStarMapModel: () => ({ status: 'ready', data: model, retry: vi.fn() }),
}));

const { KillStory } = await import('./KillStory');

const TIME = Date.UTC(2026, 11, 24, 1, 43);
const nearby = (killmailId: number, more: Partial<NearbyKill> = {}): NearbyKill => ({
  killmailId,
  hash: `h${killmailId}`,
  time: TIME + killmailId * 60_000,
  systemId: TAMA,
  victim: { characterId: killmailId, shipTypeId: 621, corporationId: null },
  victimName: `Pilot ${killmailId}`,
  attackerIds: [900],
  value: 2_000_000,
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
  render(
    <KillStory
      killmailId={50}
      detail={detailIn(systemId)}
      report={{ shown: [], more: 0, total: 1, names: new Map([[77, 'Vale Orin']]), place: null }}
      typeLabel={(id) => (id === 638 ? 'Raven' : 'Caracal')}
    />
  );
}
const rows = () => within(screen.getByRole('list')).getAllByRole('listitem');

describe('KillStory', () => {
  beforeEach(() => {
    mocks.fetchRelatedKills.mockReset();
    mocks.openKillmail.mockReset();
  });
  afterEach(() => mocks.isStreamMode.mockReturnValue(false));

  it('shows this kill among the ones around it, with the count, value and map', async () => {
    mocks.fetchRelatedKills.mockImplementation(async (id: number) =>
      id === TAMA ? [nearby(2)] : [nearby(5, { systemId: KEDAMA, attackerIds: [3] })]
    );
    show();
    expect(await screen.findByText('3 kills')).toHaveTextContent(/4M.*ISK destroyed/);
    expect(screen.getByText(/Tama and one jump out/)).toBeInTheDocument();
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
  });

  it('keeps the map, with a retry, when zKillboard does not answer', async () => {
    mocks.fetchRelatedKills.mockResolvedValue(null);
    show();
    expect(await screen.findByText(/couldn't be read from zKillboard/)).toHaveClass(
      'stream:hidden'
    );
    expect(screen.getByRole('img', { name: /Map of Tama/ })).toBeInTheDocument();
    expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(1);
    mocks.fetchRelatedKills.mockResolvedValue([]);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('1 kill')).toBeInTheDocument();
  });

  it('lists the kills without a map in wormhole space, and asks for no neighbour', async () => {
    mocks.fetchRelatedKills.mockResolvedValue([nearby(2, { systemId: J_SPACE })]);
    show(J_SPACE);
    expect(await screen.findByText('2 kills')).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: /Map of/ })).not.toBeInTheDocument();
    expect(mocks.fetchRelatedKills).toHaveBeenCalledTimes(1);
  });

  it('shows fewer rows on air than on the site', async () => {
    mocks.isStreamMode.mockReturnValue(true);
    mocks.fetchRelatedKills.mockImplementation(async (id: number) =>
      id === TAMA ? Array.from({ length: 9 }, (_, i) => nearby(i + 1)) : []
    );
    show();
    expect(await screen.findByText('10 kills')).toBeInTheDocument();
    expect(rows()).toHaveLength(4);
    expect(screen.getByRole('link', { name: /6 more on zKillboard/ })).toBeInTheDocument();
  });
});
