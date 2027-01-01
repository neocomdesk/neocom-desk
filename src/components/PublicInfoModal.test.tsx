import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useEffect } from 'react';
import { fireEvent, act, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { http, HttpResponse } from 'msw';
import { mswServer } from '@/test/msw';
import '@/i18n';

vi.mock('@/lib/zkillboard', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/zkillboard')>()),
  fetchPilotStats: vi.fn(async () => ({ kind: 'no-history' })),
  fetchCorporationStats: vi.fn(async () => ({ kind: 'no-history' })),
  fetchAllianceStats: vi.fn(async () => ({ kind: 'no-history' })),
  fetchPilotKillmails: vi.fn(async () => ({ ok: true, entries: [] })),
}));
const openInfoMock = vi.hoisted(() => vi.fn());
vi.mock('@/esi/endpoints', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/esi/endpoints')>()),
  postOpenWindowInformation: openInfoMock,
}));
vi.mock('@/sde/loadSde', () => ({ loadTypes: vi.fn(async () => ({})) }));
vi.mock('@/features/interactions/InteractionsTab', () => ({
  default: ({ otherId, otherName }: { otherId: number; otherName: string }) => (
    <p>
      Interactions with {otherName} ({otherId})
    </p>
  ),
}));
import { ESI_BASE_URL } from '@/esi/client';
import { db } from '@/db';
import { PublicInfoModal } from './PublicInfoModal';
import { fetchPilotKillmails } from '@/lib/zkillboard';
import { EntityInfoRoute } from '@/features/entities';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { usePublicInfoModalStore } from '@/stores/publicInfoModal';

const server = mswServer();

beforeEach(async () => {
  await db.esiCache.clear();
  await db.characters.clear();
  usePublicInfoModalStore.setState({ request: null });
  server.use(
    http.post(`${ESI_BASE_URL}/characters/affiliation`, () => HttpResponse.json([])),
    http.post(`${ESI_BASE_URL}/universe/names`, () => HttpResponse.json([])),
    http.get(`${ESI_BASE_URL}/corporations/:id/alliancehistory`, () => HttpResponse.json([])),
    http.get(`${ESI_BASE_URL}/alliances/:id/corporations`, () => HttpResponse.json([]))
  );
});

function mockCharacter(id: number, body: Record<string, unknown>) {
  server.use(http.get(`${ESI_BASE_URL}/characters/${id}`, () => HttpResponse.json(body)));
}
function mockCorporation(id: number, body: Record<string, unknown>) {
  server.use(http.get(`${ESI_BASE_URL}/corporations/${id}`, () => HttpResponse.json(body)));
}
function mockAlliance(id: number, body: Record<string, unknown>) {
  server.use(http.get(`${ESI_BASE_URL}/alliances/${id}`, () => HttpResponse.json(body)));
}
const probe: { navigate: (path: string) => void } = { navigate: () => {} };
function NavigateProbe() {
  const navigate = useNavigate();
  useEffect(() => {
    probe.navigate = navigate;
  }, [navigate]);
  return null;
}
const navigateTo = (path: string) => probe.navigate(path);
const locationProbe = { search: '' };
function LocationProbe() {
  const location = useLocation();
  useEffect(() => {
    locationProbe.search = location.search;
  });
  return null;
}

function renderModal() {
  render(
    <MemoryRouter initialEntries={['/contacts']}>
      <EntityInfoRoute />
      <PublicInfoModal />
      <NavigateProbe />
      <LocationProbe />
    </MemoryRouter>
  );
}

function mockNames(entries: { id: number; name: string }[]) {
  server.use(
    http.post(`${ESI_BASE_URL}/universe/names`, () =>
      HttpResponse.json(entries.map((e) => ({ ...e, category: 'character' })))
    )
  );
}

describe('PublicInfoModal — Open in EVE', () => {
  it('opens the window of the entity the dialog shows', async () => {
    await db.characters.put({ characterId: 5, name: 'Me', ownerHash: 'oh', addedAt: 1 });
    await db.tokens.put({
      characterId: 5,
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: Date.now() + 3_600_000,
      scopes: ['esi-ui.open_window.v1'],
    });
    useActiveCharacter.setState({ activeCharacterId: 5, hydrated: true });
    openInfoMock.mockResolvedValue({ data: null });
    mockCharacter(91, {
      name: 'Some Pilot',
      corporation_id: 2,
      alliance_id: 3,
      birthday: '2020-01-01T00:00:00Z',
      bloodline_id: 1,
      gender: 'male',
      race_id: 1,
    });
    mockCorporation(2, {
      name: 'Some Corp',
      ticker: 'SOME',
      ceo_id: 99,
      creator_id: 99,
      member_count: 42,
      tax_rates: { isk: 10 },
      alliance_id: 3,
    });
    mockAlliance(3, {
      name: 'Some Alliance',
      ticker: 'SOAL',
      creator_corporation_id: 2,
      creator_id: 99,
      date_founded: '2019-01-01T00:00:00Z',
    });
    mockNames([
      { id: 99, name: 'CEO Pilot' },
      { id: 2, name: 'Some Corp' },
    ]);

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 91));
    const dialog = await screen.findByRole('dialog');

    const pressOpen = async (name: string) => {
      openInfoMock.mockClear();
      (await within(dialog).findByRole('button', { name: `Open in EVE: ${name}` })).click();
      await waitFor(() => expect(openInfoMock).toHaveBeenCalledTimes(1));
    };
    await pressOpen('Some Pilot');
    expect(openInfoMock).toHaveBeenCalledWith(5, 91);

    (await within(dialog).findByRole('link', { name: 'Some Corp' })).click();
    await screen.findByText('[SOME]');
    await pressOpen('Some Corp');
    expect(openInfoMock).toHaveBeenCalledWith(5, 2);
  });
});

describe('PublicInfoModal', () => {
  it('renders nothing when no request is open', () => {
    renderModal();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  const pilotOf = (name: string, corporationId: number, extra: Record<string, unknown> = {}) => ({
    name,
    corporation_id: corporationId,
    birthday: '2020-01-01T00:00:00Z',
    bloodline_id: 1,
    gender: 'male',
    race_id: 1,
    ...extra,
  });
  const corpOf = (name: string, ticker: string, extra: Record<string, unknown> = {}) => ({
    name,
    ticker,
    ceo_id: 99,
    creator_id: 99,
    member_count: 42,
    tax_rates: { isk: 10 },
    ...extra,
  });
  const zkillLink = (dialog: HTMLElement) =>
    within(dialog).queryByRole('link', { name: /^zKillboard\s*\(opens/ });

  it('gives a pilot no Corporation or Alliance tab: their names open their own dialog, with Back', async () => {
    mockCharacter(91, pilotOf('Some Pilot', 2, { alliance_id: 3 }));
    mockCorporation(2, corpOf('Some Corp', 'SOME', { alliance_id: 3 }));
    mockAlliance(3, {
      name: 'Some Alliance',
      ticker: 'SOAL',
      creator_corporation_id: 2,
      creator_id: 99,
      date_founded: '2019-01-01T00:00:00Z',
    });
    mockNames([
      { id: 2, name: 'Some Corp' },
      { id: 3, name: 'Some Alliance' },
    ]);

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 91));

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('link', { name: 'Some Alliance' });
    expect(within(dialog).getByRole('tab', { name: 'Overview' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('tab', { name: 'Corporation' })).not.toBeInTheDocument();
    expect(zkillLink(dialog)).toHaveAttribute('href', 'https://zkillboard.com/character/91/');

    within(dialog).getByRole('link', { name: 'Some Corp' }).click();
    const corporation = await screen.findByRole('dialog', { name: /Some Corp/ });
    await within(corporation).findByText('[SOME]');
    expect(within(corporation).queryByRole('tablist')).not.toBeInTheDocument();
    expect(zkillLink(corporation)).toHaveAttribute('href', 'https://zkillboard.com/corporation/2/');
    expect(within(corporation).getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });

  it('leaves out the alliance of a pilot who has none', async () => {
    mockCharacter(92, pilotOf('No Alliance Pilot', 4));
    mockNames([{ id: 4, name: 'Solo Corp' }]);

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 92));

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('link', { name: 'Solo Corp' });
    expect(within(dialog).queryByText('None')).not.toBeInTheDocument();
  });

  it('offers Try again on a failed corporation, and shows it once it reads', async () => {
    server.use(http.get(`${ESI_BASE_URL}/corporations/5`, () => HttpResponse.error()));

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('corporation', 5));

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Could not load');
    expect(zkillLink(dialog)).not.toBeInTheDocument();

    mockCorporation(5, corpOf('Fixed Corp', 'FIX'));
    within(dialog).getByRole('button', { name: 'Try again' }).click();

    expect(await within(dialog).findByText('[FIX]')).toBeInTheDocument();
    expect(screen.queryByText('Could not load')).not.toBeInTheDocument();
  });

  it('leads a pilot with four figures', async () => {
    mockCharacter(96, pilotOf('Lookup Pilot', 9, { security_status: -4.56 }));
    mockNames([{ id: 9, name: 'Lookup Corp' }]);

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 96));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('No kills or losses on zKillboard')).toBeInTheDocument();
    expect(within(dialog).getByText('-4.6')).toBeInTheDocument();
    expect(within(dialog).getByText('Character age')).toBeInTheDocument();
    expect(within(dialog).getByText('Kills, last 30 days')).toBeInTheDocument();
    expect(within(dialog).getByText('Losses, last 30 days')).toBeInTheDocument();
    expect(within(dialog).getByText('Recent kills and losses')).toBeInTheDocument();
  });

  it('counts every loss in 30 days, not only those among the newest killmails', async () => {
    const recent = new Date(Date.now() - 86_400_000).toISOString();
    const loss = (killmailId: number) => ({
      killmailId,
      hash: 'h',
      side: 'loss' as const,
      value: null,
      detail: { time: recent } as never,
    });
    vi.mocked(fetchPilotKillmails).mockImplementation(async (_id, limit) => ({
      ok: true,
      entries:
        limit === Number.POSITIVE_INFINITY ? Array.from({ length: 30 }, (_, i) => loss(i + 1)) : [],
    }));
    mockCharacter(99, pilotOf('Busy Pilot', 9));

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 99));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('30')).toBeInTheDocument();
    vi.mocked(fetchPilotKillmails).mockImplementation(async () => ({ ok: true, entries: [] }));
  });

  it("follows the live affiliation, not a stale public record's corporation", async () => {
    mockCharacter(97, pilotOf('Moved Pilot', 10));
    server.use(
      http.post(`${ESI_BASE_URL}/characters/affiliation`, () =>
        HttpResponse.json([{ character_id: 97, corporation_id: 11 }])
      )
    );
    mockNames([{ id: 11, name: 'New Home' }]);

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 97));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('link', { name: 'New Home' })).toBeInTheDocument();
  });

  it('says a character EVE has no record of was not found, apart from a load failure', async () => {
    server.use(
      http.get(`${ESI_BASE_URL}/characters/98`, () =>
        HttpResponse.json({ error: 'Character not found' }, { status: 404 })
      )
    );

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('character', 98));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText("This character couldn't be found")).toBeInTheDocument();
    expect(within(dialog).queryByRole('tab')).not.toBeInTheDocument();
    expect(zkillLink(dialog)).not.toBeInTheDocument();
  });

  it('closes when a link inside it changes page, but not for a query-only change', async () => {
    mockCorporation(2, {
      name: 'Some Corp',
      ticker: 'SOME',
      ceo_id: 99,
      creator_id: 99,
      member_count: 42,
      tax_rates: { isk: 10 },
    });

    renderModal();
    act(() => usePublicInfoModalStore.getState().open('corporation', 2));
    await screen.findByText('[SOME]');

    act(() => navigateTo('/contacts?tab=all&info=corporation-2'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    act(() => navigateTo('/fittings/edit'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(usePublicInfoModalStore.getState().request).toBeNull();
  });

  describe('Interactions tab', () => {
    const pilot = {
      name: 'Mira Vell',
      corporation_id: 2,
      birthday: '2020-01-01T00:00:00Z',
      bloodline_id: 1,
      gender: 'female',
      race_id: 1,
      security_status: 0,
    };
    const corp = { name: 'Some Corp', ticker: 'SOME', ceo_id: 99, creator_id: 99, member_count: 4 };

    async function openPilot(id: number) {
      mockCharacter(id, pilot);
      mockCorporation(2, corp);
      renderModal();
      act(() => usePublicInfoModalStore.getState().open('character', id));
      return within(await screen.findByRole('dialog'));
    }

    it('is offered for another pilot once a Character is signed in, and rides the URL', async () => {
      await db.characters.put({ characterId: 5, name: 'Me', ownerHash: 'oh', addedAt: 1 });
      const dialog = await openPilot(91);
      const tab = await dialog.findByRole('tab', { name: 'Interactions' });
      tab.click();
      expect(await dialog.findByText('Interactions with Mira Vell (91)')).toBeInTheDocument();
      await waitFor(() => expect(locationProbe.search).toContain('infoTab=interactions'));
      dialog.getByRole('tab', { name: 'Employment' }).click();
      await waitFor(() => expect(locationProbe.search).toContain('infoTab=employment'));
    });

    it('opens on the tab a URL names, so Back from a row lands here', async () => {
      await db.characters.put({ characterId: 5, name: 'Me', ownerHash: 'oh', addedAt: 1 });
      mockCharacter(91, pilot);
      mockCorporation(2, corp);
      render(
        <MemoryRouter initialEntries={['/contacts?info=character-91&infoTab=interactions']}>
          <EntityInfoRoute />
          <PublicInfoModal />
        </MemoryRouter>
      );
      expect(await screen.findByText('Interactions with Mira Vell (91)')).toBeInTheDocument();
    });

    it('is not offered for one of your own Characters, or with no Character signed in', async () => {
      await db.characters.put({ characterId: 91, name: 'Mira Vell', ownerHash: 'oh', addedAt: 1 });
      const own = await openPilot(91);
      await own.findByRole('tab', { name: 'Employment' });
      expect(own.queryByRole('tab', { name: 'Interactions' })).toBeNull();
    });
  });

  describe('Employment tab', () => {
    const char = {
      name: 'Hist Pilot',
      corporation_id: 2,
      birthday: '2020-01-01T00:00:00Z',
      bloodline_id: 1,
      gender: 'male',
      race_id: 1,
      security_status: 1.5,
    };
    const corp = {
      name: 'Some Corp',
      ticker: 'SOME',
      ceo_id: 99,
      creator_id: 99,
      member_count: 42,
      tax_rates: { isk: 10 },
    };

    it('lazy-loads the character corporation history only once the tab is opened', async () => {
      let historyRequests = 0;
      mockCharacter(91, char);
      mockCorporation(2, corp);
      server.use(
        http.get(`${ESI_BASE_URL}/characters/91/corporationhistory`, () => {
          historyRequests++;
          return HttpResponse.json([
            { corporation_id: 10, record_id: 1, start_date: '2020-01-01T00:00:00Z' },
            { corporation_id: 2, record_id: 2, start_date: '2022-01-01T00:00:00Z' },
          ]);
        })
      );
      mockNames([
        { id: 10, name: 'Old Corp' },
        { id: 2, name: 'Some Corp' },
        { id: 99, name: 'CEO Pilot' },
      ]);

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('character', 91));

      const dialog = await screen.findByRole('dialog');
      const tab = await within(dialog).findByRole('tab', { name: 'Employment' });
      await within(dialog).findByRole('link', { name: 'Some Corp' });
      expect(historyRequests).toBe(0);

      tab.click();

      expect(await within(dialog).findByText('Old Corp')).toBeInTheDocument();
      expect(within(dialog).getByText('Current')).toBeInTheDocument();
      expect(historyRequests).toBe(1);
    });

    it('shows an empty state for an empty history', async () => {
      mockCharacter(91, char);
      mockCorporation(2, corp);
      mockNames([{ id: 99, name: 'CEO Pilot' }]);
      server.use(
        http.get(`${ESI_BASE_URL}/characters/91/corporationhistory`, () => HttpResponse.json([]))
      );

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('character', 91));

      const dialog = await screen.findByRole('dialog');
      (await within(dialog).findByRole('tab', { name: 'Employment' })).click();

      expect(await within(dialog).findByText('No employment history')).toBeInTheDocument();
    });

    it('shows the error state when the history is unreadable and uncached', async () => {
      mockCharacter(91, char);
      mockCorporation(2, corp);
      mockNames([{ id: 99, name: 'CEO Pilot' }]);
      server.use(
        http.get(`${ESI_BASE_URL}/characters/91/corporationhistory`, () => HttpResponse.error())
      );

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('character', 91));

      const dialog = await screen.findByRole('dialog');
      (await within(dialog).findByRole('tab', { name: 'Employment' })).click();

      expect(await within(dialog).findByText('Could not load')).toBeInTheDocument();
    });

    it('has no Employment tab for a corporation request', async () => {
      mockCorporation(2, corp);
      mockNames([{ id: 99, name: 'CEO Pilot' }]);

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('corporation', 2));

      const dialog = await screen.findByRole('dialog');
      await screen.findByText('[SOME]');
      expect(within(dialog).queryByRole('tab', { name: 'Employment' })).not.toBeInTheDocument();
    });
  });

  describe('Corporation tab', () => {
    it('shows who the corporation is, its alliance history and its description', async () => {
      mockCorporation(98000001, {
        name: 'Vrask Holdings',
        ticker: 'VRSK',
        ceo_id: 90000001,
        creator_id: 90000002,
        member_count: 142,
        tax_rates: { isk: 10 },
        alliance_id: 99000001,
        date_founded: '2019-04-12T00:00:00Z',
        war_eligible: true,
        url: 'https://example.com/vrsk',
        description: '<b>Recruiting</b> nullsec pilots.',
      });
      mockAlliance(99000001, { name: 'Brave Collective', ticker: 'BRAVE' });
      mockNames([
        { id: 90000001, name: 'Kaelen Vrask' },
        { id: 90000002, name: 'Oren Vrask' },
        { id: 99000001, name: 'Brave Collective' },
        { id: 99000002, name: 'Test Alliance' },
      ]);
      server.use(
        http.get(`${ESI_BASE_URL}/corporations/98000001/alliancehistory`, () =>
          HttpResponse.json([
            { record_id: 2, alliance_id: 99000001, start_date: '2022-03-10T00:00:00Z' },
            { record_id: 1, alliance_id: 99000002, start_date: '2019-06-01T00:00:00Z' },
          ])
        )
      );

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('corporation', 98000001));

      const dialog = await screen.findByRole('dialog');
      await within(dialog).findByText('[VRSK]');
      expect(within(dialog).getByText('War eligible')).toBeInTheDocument();
      expect(within(dialog).getByText('142')).toBeInTheDocument();
      expect(await within(dialog).findByText('10%')).toBeInTheDocument();
      expect(within(dialog).getByRole('link', { name: 'Kaelen Vrask' })).toBeInTheDocument();
      expect(within(dialog).getByRole('link', { name: 'Oren Vrask' })).toBeInTheDocument();
      expect(within(dialog).getByRole('link', { name: /^Website\s*\(opens/ })).toHaveAttribute(
        'href',
        'https://example.com/vrsk'
      );
      expect(within(dialog).getByText('Recruiting').tagName).toBe('B');

      const history = await within(dialog).findByRole('region', { name: 'Alliance history' });
      expect(within(history).getByRole('link', { name: 'Test Alliance' })).toBeInTheDocument();
      expect(within(dialog).getByText(/^since /)).toBeInTheDocument();
    });

    it('opens the CEO in the modal when their name is clicked', async () => {
      mockCorporation(98000001, {
        name: 'Vrask Holdings',
        ticker: 'VRSK',
        ceo_id: 90000001,
        creator_id: 90000001,
        member_count: 1,
        tax_rates: { isk: 0 },
      });
      mockNames([{ id: 90000001, name: 'Kaelen Vrask' }]);

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('corporation', 98000001));

      const dialog = await screen.findByRole('dialog');
      (await within(dialog).findAllByRole('link', { name: 'Kaelen Vrask' }))[0].click();
      await waitFor(() =>
        expect(usePublicInfoModalStore.getState().request).toEqual({
          kind: 'character',
          id: 90000001,
        })
      );
    });

    it('gives an NPC corporation no killboard and no alliance history', async () => {
      mockCorporation(1000125, {
        name: 'Sisters of EVE',
        ticker: 'SOE',
        ceo_id: 3000001,
        creator_id: 1,
        member_count: 0,
        tax_rates: { isk: 0 },
      });

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('corporation', 1000125));

      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByText('[SOE]')).toBeInTheDocument();
      expect(
        within(dialog).queryByRole('link', { name: /^zKillboard\s*\(opens/ })
      ).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('region', { name: 'Alliance history' })).toBeNull();
    });
  });

  describe('NPC agent', () => {
    it('shows a slim card and no Employment tab', async () => {
      mockCharacter(3008416, {
        name: 'Sister Alitura',
        corporation_id: 1000125,
        birthday: '2003-05-06T00:00:00Z',
        bloodline_id: 1,
        gender: 'female',
        race_id: 1,
      });
      mockCorporation(1000125, {
        name: 'Sisters of EVE',
        ticker: 'SOE',
        ceo_id: 3000001,
        creator_id: 1,
        member_count: 0,
        tax_rates: { isk: 0 },
      });
      mockNames([{ id: 1000125, name: 'Sisters of EVE' }]);

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('character', 3008416));

      const dialog = await screen.findByRole('dialog');
      expect(await within(dialog).findByText('Agent')).toBeInTheDocument();
      expect(within(dialog).queryByText('No kills or losses on zKillboard')).toBeNull();
      expect(within(dialog).queryByRole('tab')).not.toBeInTheDocument();
    });
  });

  describe('Alliance tab', () => {
    it('shows the executor, founder and every member corporation, each opening in the modal', async () => {
      mockAlliance(99005130, {
        name: 'EvE-Scout Enclave',
        ticker: 'SC0UT',
        creator_id: 95142600,
        creator_corporation_id: 98361601,
        executor_corporation_id: 98361601,
        date_founded: '2015-01-23T10:37:01Z',
      });
      mockNames([
        { id: 95142600, name: 'G8keeper' },
        { id: 98361601, name: 'EvE-Scout Rescue' },
        { id: 98372649, name: 'Signal Cartel' },
      ]);
      server.use(
        http.get(`${ESI_BASE_URL}/alliances/99005130/corporations`, () =>
          HttpResponse.json([98372649, 98361601])
        )
      );

      renderModal();
      act(() => usePublicInfoModalStore.getState().open('alliance', 99005130));

      const dialog = await screen.findByRole('dialog');
      await within(dialog).findByText('[SC0UT]');
      expect(await within(dialog).findByRole('link', { name: 'G8keeper' })).toBeInTheDocument();
      expect(within(dialog).getByText('Jan 23, 2015')).toBeInTheDocument();

      fireEvent.click(
        await within(dialog).findByRole('button', { name: /^Member corporations\s*2$/ })
      );
      within(dialog).getByRole('link', { name: 'Signal Cartel' }).click();
      await waitFor(() =>
        expect(usePublicInfoModalStore.getState().request).toEqual({
          kind: 'corporation',
          id: 98372649,
        })
      );
    });
  });
});
