import { SYNCED_PI_COLONY_CUSTOMS_KEY } from '@/features/pi/customsOverride';
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
  onTestFailed,
  vi,
} from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { sdeRecords } from '@/test/msw';
import { sdeRecordJson } from '@/test/sdeType';
import '@/i18n';
import { db } from '@/db';
import { ACTIVE_CHARACTER_KEY, useActiveCharacter } from '@/stores/activeCharacter';
import { usePublicInfo } from '@/stores/publicInfo';
import { useAuthFailure } from '@/stores/authFailure';
import { DEFAULT_PI_CADENCE, PI_CADENCE_KEY, useCadence } from '@/features/pi/cadencePref';
import { useCharacterFilterPicks } from '@/features/character/characterFilterPicks';
import {
  useShowAltColonies,
  DEFAULT_PI_COLONIES_SHOW_ALTS,
  PI_COLONIES_SHOW_ALTS_KEY,
} from '@/features/pi/showAltColoniesPref';
import { App } from '@/app/App';
import { renderIndustryRoutes } from '@/test/industryRoutes';
import { piTier } from '@/engine/pi/chain';
import * as routeChunks from '@/app/routeChunks';
import { loadPlanPrices } from '@/features/pi/planPrices';
import type { PiData } from '@/sde/types';
import { DAY_MS } from '@/lib/age';
import { configureClipboard } from '@/lib/clipboard';
import { webPushSupport } from '@/sync/webPushSupport';
import {
  DEFAULT_NOTIFICATION_PROMPT_STATE,
  useNotificationPromptState,
} from '@/features/notifications/permission';

const BUILD_HEADING = 'Best for your planet types';
const GOAL_HEADING = 'Can my planets make this?';
const MAP_HEADING = 'How is it made?';
const PICKER = 'What do you want to do?';

const WATER = 3645;
const WATER_NAME = 'Water';
const TRANSMITTER = 9840;
const TRANSMITTER_NAME = 'Transmitter';

vi.mock('@/sync/webPushSupport', () => ({ webPushSupport: vi.fn(() => 'unsupported') }));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}));

const piData = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;

vi.mock('@/sde/loadSde', () => ({
  loadSkills: vi.fn(async () => []),
  loadTypes: vi.fn(async () => ({})),
  loadBlueprints: vi.fn(async () => ({})),
  loadPi: vi.fn(async () => piData),
  loadPiPlanetRadius: vi.fn(async () => ({ [String(40000001)]: 5_000 })),
  loadPiSystemPlanets: vi.fn(async () => ({})),
  loadMarketWideTrees: vi.fn(async () => ({})),
  loadPlanetSystems: vi.fn(async () => ({})),
  loadStargateSystems: vi.fn(async () => ({})),
}));

vi.mock('@/features/pi/planPrices', () => ({
  loadPlanPrices: vi.fn(async (_hub: unknown, typeIds: number[]) => {
    const prices: Record<number, number> = {};
    const buyPrices: Record<number, number> = {};
    for (const typeId of typeIds) {
      const price = [5, 760, 14_000, 100_000, 1_900_000][piTier(typeId, piData)];
      prices[typeId] = price;
      buyPrices[typeId] = price * 0.95;
    }
    return { prices, buyPrices, unpriced: [], failed: false, fetchedAt: new Date() };
  }),
}));

const probe = vi.hoisted(() => ({ on: false, log: [] as string[] }));
vi.mock('@/features/character/useCharacters', async (importOriginal) => {
  const real = await importOriginal<{ useCharacterCountOrLoading: () => number | undefined }>();
  return {
    ...real,
    useCharacterCountOrLoading: () => {
      const count = real.useCharacterCountOrLoading();
      if (probe.on) {
        const caller = new Error().stack?.split('\n')[2]?.trim().split(' ')[1];
        probe.log.push(`${Math.round(performance.now())} ${caller} count=${count}`);
      }
      return count;
    },
  };
});

const JUMP_BASIS = vi.hoisted(() => ({
  rules: {},
  network: {},
  key: 'test',
  hydrated: true,
  podKillsUnavailable: false,
}));
vi.mock('@/features/route/jumpBasis', () => ({
  useSharedJumpBasis: () => JUMP_BASIS,
  JumpBasisProvider: ({ children }: { children: React.ReactNode }) => children,
  jumpsBetween: vi.fn(async () => ({ kind: 'known', jumps: 7 })),
}));

const CHAR_ID = 91;
const ESI = 'https://esi.evetech.net';
const PLANET_ID = 40000001;
const SYSTEM_ID = 30000142;
const AMARR_SYSTEM_ID = 30002187;

const planetsPayload = [
  {
    solar_system_id: SYSTEM_ID,
    planet_id: PLANET_ID,
    planet_type: 'temperate' as const,
    owner_id: CHAR_ID,
    last_update: '2026-08-30T00:00:00Z',
    upgrade_level: 3,
    num_pins: 1,
  },
];

const EXPIRED_TIME = '2020-01-01T00:00:00Z';

const detailPayload = {
  links: [],
  pins: [
    {
      pin_id: 1,
      type_id: 2848,
      latitude: 0,
      longitude: 0,
      expiry_time: EXPIRED_TIME,
      extractor_details: { heads: [{ head_id: 1, latitude: 0, longitude: 0 }] },
    },
  ],
  routes: [],
};

const PRODUCT_ID = 2307;
const FACTORY_TYPE_ID = 3001;
const STORAGE_TYPE_ID = 3002;
const SCHEMATIC_ID = 131;

const NAMES: Record<number, { name: string; category: string }> = {
  [SYSTEM_ID]: { name: 'Jita', category: 'solar_system' },
  2848: { name: 'Extractor Control Unit', category: 'inventory_type' },
  [PRODUCT_ID]: { name: 'Felsic Magma', category: 'inventory_type' },
  [FACTORY_TYPE_ID]: { name: 'Basic Industry Facility', category: 'inventory_type' },
  [STORAGE_TYPE_ID]: { name: 'Storage Facility', category: 'inventory_type' },
};

const roleCardsDetailPayload = {
  links: [],
  routes: [],
  pins: [
    { pin_id: 10, type_id: FACTORY_TYPE_ID, latitude: 0, longitude: 0, schematic_id: SCHEMATIC_ID },
    { pin_id: 11, type_id: FACTORY_TYPE_ID, latitude: 0, longitude: 0, schematic_id: SCHEMATIC_ID },
    { pin_id: 12, type_id: STORAGE_TYPE_ID, latitude: 0, longitude: 0 },
  ],
};

const BASE_NOW = Date.now();

const agedDetailPayload = {
  links: [],
  pins: [
    {
      pin_id: 2,
      type_id: 2848,
      latitude: 0,
      longitude: 0,
      install_time: new Date(BASE_NOW - DAY_MS - 60_000).toISOString(),
      expiry_time: new Date(BASE_NOW + 13 * DAY_MS).toISOString(),
      extractor_details: {
        heads: [{ head_id: 1, latitude: 0, longitude: 0 }],
        product_type_id: PRODUCT_ID,
        qty_per_cycle: 6965,
        cycle_time: 1800,
      },
    },
  ],
  routes: [],
};

const decayedDetailPayload = {
  ...agedDetailPayload,
  pins: [
    {
      ...agedDetailPayload.pins[0],
      install_time: new Date(BASE_NOW - 5 * DAY_MS - 60_000).toISOString(),
      expiry_time: new Date(BASE_NOW + 9 * DAY_MS).toISOString(),
    },
  ],
};

const launchpadPin = { pin_id: 3, type_id: 2256, latitude: 0.5, longitude: 0.9 };

const server = setupServer(
  http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json(planetsPayload)),
  http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
    HttpResponse.json(detailPayload)
  ),
  sdeRecordJson('mapPlanets', PLANET_ID, {
    solarSystemID: SYSTEM_ID,
    typeID: 11,
    celestialIndex: 4,
  }),
  http.get(`${ESI}/characters/${CHAR_ID}/skills`, () =>
    HttpResponse.json({
      skills: [
        {
          skill_id: 33467,
          trained_skill_level: 4,
          active_skill_level: 4,
          skillpoints_in_skill: 90510,
        },
      ],
      total_sp: 90510,
    })
  ),
  http.post(`${ESI}/universe/names`, async ({ request }) => {
    const ids = (await request.json()) as number[];
    return HttpResponse.json(ids.filter((id) => NAMES[id]).map((id) => ({ id, ...NAMES[id] })));
  }),
  http.get(`${ESI}/characters/${CHAR_ID}/corporationhistory`, () => HttpResponse.json([])),
  sdeRecordJson('mapSolarSystems', SYSTEM_ID, { name: { en: 'Jita' }, securityStatus: 0.95 }),
  ...sdeRecords({})
);

const plannableDetailPayload = {
  links: [{ source_pin_id: 3, destination_pin_id: 2, link_level: 0 }],
  routes: [],
  pins: [
    {
      ...agedDetailPayload.pins[0],
      latitude: 0.2,
      longitude: 0.4,
      extractor_details: {
        ...agedDetailPayload.pins[0].extractor_details,
        heads: Array.from({ length: 6 }, (_, i) => ({ head_id: i, latitude: 0, longitude: 0 })),
        product_type_id: 2268,
      },
    },
    { pin_id: 3, type_id: 2256, latitude: 0.5, longitude: 0.9 },
  ],
};

async function resetSession(): Promise<void> {
  await db.characters.clear();
  await db.tokens.clear();
  await db.settings.clear();
  await db.esiCache.clear();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  usePublicInfo.setState({ byCharacterId: {} });
  useShowAltColonies.setState({ value: DEFAULT_PI_COLONIES_SHOW_ALTS, hydrated: false });
  useCharacterFilterPicks.setState({ value: {}, hydrated: false });

  await db.characters.put({ characterId: CHAR_ID, name: 'Pilot One', ownerHash: 'oh', addedAt: 1 });
  await db.tokens.put({
    characterId: CHAR_ID,
    accessToken: 'access-token',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    scopes: ['esi-planets.manage_planets.v1'],
  });
  await db.settings.put({ key: ACTIVE_CHARACTER_KEY, value: CHAR_ID });
  window.history.pushState({}, '', '/planetary-industry/colonies');
}

beforeAll(async () => {
  server.listen({ onUnhandledRequest: 'error' });
  await routeChunks.loadPlanetaryIndustry();
  await resetSession();
  window.history.pushState({}, '', '/planetary-industry/plan?q=find-best');
  const { unmount } = render(<App />);
  await screen.findByRole('heading', { name: BUILD_HEADING }, { timeout: 25_000 });
  unmount();
  window.history.pushState({}, '', '/planetary-industry/map');
  const warmMap = await renderIndustryRoutes();
  await screen.findByRole('heading', { name: MAP_HEADING }, { timeout: 25_000 });
  warmMap.unmount();
  server.resetHandlers();
}, 60_000);
afterAll(() => server.close());
afterEach(() => server.resetHandlers());
beforeEach(async () => {
  useAuthFailure.setState({ failure: null });
  await db.settings.delete(PI_CADENCE_KEY);
  useCadence.setState({ value: DEFAULT_PI_CADENCE, hydrated: false });
  await resetSession();
});

const PLANETS_SCOPE = 'esi-planets.manage_planets.v1';

async function addAlt(characterId: number, name: string, scopes: string[]) {
  await db.characters.put({
    characterId,
    name,
    ownerHash: `oh${characterId}`,
    addedAt: characterId,
  });
  await db.tokens.put({
    characterId,
    accessToken: 'access-token',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3_600_000,
    scopes,
  });
}

async function settled() {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Refresh' })).not.toHaveAttribute('aria-disabled')
  );
  await screen.findByTestId('pi-price-line');
}

function rowNamed(planet: string): RegExp {
  return new RegExp(`^(?!More actions).*${planet}(?![IVX\\d])`);
}

function colonyOf(button: HTMLElement): HTMLElement {
  const colony = button.closest('[data-colony-status]');
  if (!(colony instanceof HTMLElement)) throw new Error('not a colony row');
  return colony;
}

async function openRow(planet: string): Promise<{ row: HTMLElement; button: HTMLElement }> {
  const button = await screen.findByRole('button', { name: rowNamed(planet) });
  if (button.getAttribute('aria-expanded') !== 'true') fireEvent.click(button);
  return { row: colonyOf(button), button };
}

async function colonyPanelFor(planet: string): Promise<HTMLElement> {
  await settled();
  return (await openRow(planet)).row;
}

function groupOf(element: HTMLElement): string {
  const section = element.closest('section');
  if (!section) throw new Error('no colony group');
  return within(section).getAllByRole('heading')[0].textContent ?? '';
}

function rowStatuses(): (string | null)[] {
  return [...document.querySelectorAll('[data-colony-status]')].map((row) =>
    row.getAttribute('data-colony-status')
  );
}

function detailItem(panel: HTMLElement, name: string): HTMLElement {
  const item = within(panel)
    .getAllByRole('listitem')
    .find((each) => each.textContent?.startsWith(name));
  if (!item) throw new Error(`no ${name} in the opened row`);
  return item;
}

const scopePicker = () =>
  screen.findByRole('button', { name: /^(This character|All characters · )/ });
async function pickScope(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(await scopePicker());
  await user.click(await screen.findByRole('menuitemradio', { name }));
}

describe('PlanetaryIndustry', () => {
  it('lists a colony with its planet, and shows the extractor as stopped from expiry_time alone', async () => {
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(panel).toHaveAttribute('data-colony-status', 'stopped');
    expect(
      within(panel).getByRole('button', {
        name: /^Jita IV.*Stopped .+ ago.*Restart the extractor/,
      })
    ).toHaveAttribute('aria-expanded', 'true');
    expect(detailItem(panel, 'Unknown product')).toHaveTextContent(/Stopped.*1 head/);
    expect(
      within(panel).getByRole('checkbox', { name: /Restart the extractor/ })
    ).toBeInTheDocument();
  });

  it('reads a colony whose extractors all stopped as stopped, never unknown or blank', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets`, () =>
        HttpResponse.json([
          { ...planetsPayload[0], last_update: new Date(BASE_NOW - 2 * DAY_MS).toISOString() },
        ])
      ),
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json({
          ...agedDetailPayload,
          pins: [
            {
              ...agedDetailPayload.pins[0],
              install_time: new Date(BASE_NOW - 2 * DAY_MS).toISOString(),
              expiry_time: new Date(BASE_NOW - DAY_MS).toISOString(),
            },
            launchpadPin,
          ],
          routes: [
            {
              route_id: 1,
              source_pin_id: 2,
              destination_pin_id: 3,
              content_type_id: PRODUCT_ID,
              quantity: 1000,
            },
          ],
        })
      )
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(panel).toHaveAttribute('data-colony-status', 'stopped');
    expect(
      within(panel).getByRole('button', { name: /^Jita IV.*Stopped .+ ago/ })
    ).toBeInTheDocument();
    expect(within(panel).getByText('Stopped')).toBeInTheDocument();
    expect(within(panel).queryByText(/^(Fed|Room until)/)).not.toBeInTheDocument();
    expect(within(panel).queryByText(/No details yet/)).not.toBeInTheDocument();
  });

  it('leads with the next thing to do, and how long it takes', async () => {
    await renderIndustryRoutes();
    await settled();
    expect(screen.getByRole('heading', { name: '1 colony needs you now' })).toBeInTheDocument();
    expect(screen.getByText(/^About \d+ minutes?$/)).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /^Jita IV.*Restart the extractor/ });
    expect(groupOf(row)).toMatch(/^Do now/);
  });

  it('shows the empty state when there are no colonies', async () => {
    server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
    await renderIndustryRoutes();
    expect(await screen.findByText('No colonies yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Find the best thing to build/ })).toHaveAttribute(
      'href',
      '/planetary-industry/plan'
    );
  });

  it('shows a re-login prompt when the planets scope itself was revoked', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    await renderIndustryRoutes();
    expect(await screen.findByText(/: log in again$/)).toBeInTheDocument();
  });

  it('shows the alt-colonies toggle alongside the re-login prompt, not instead of it, when an alt has cached colonies', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets`, () =>
        HttpResponse.json({ error: 'missing scope' }, { status: 403 })
      )
    );
    const ALT_ID = 92;
    const ALT_PLANET_ID = 40000002;
    await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
    await db.esiCache.put({
      characterId: ALT_ID,
      key: 'planets',
      value: [{ ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID }],
      fetchedAt: Date.now(),
    });
    await db.esiCache.put({
      characterId: ALT_ID,
      key: `planet:${ALT_PLANET_ID}`,
      value: detailPayload,
      fetchedAt: Date.now(),
    });

    await renderIndustryRoutes();

    expect((await screen.findAllByText(/: log in again$/)).length).toBeGreaterThan(0);
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);
    const altRow = await screen.findByRole('button', {
      name: rowNamed(`Planet #${ALT_PLANET_ID}`),
    });
    expect(altRow).toHaveAttribute('aria-expanded', 'false');

    await user.click(altRow);
    expect(altRow).toHaveAttribute('aria-expanded', 'true');
    expect(
      within(colonyOf(altRow)).getByRole('button', { name: 'Switch to Alt Two' })
    ).toBeInTheDocument();
  });

  it("opens a colony's ⋮ menu by right-click on the row too, but leaves its links to the browser", async () => {
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    const link = within(panel).getByRole('link', { name: 'What else could it make?' });
    const onLink = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    link.dispatchEvent(onLink);
    expect(onLink.defaultPrevented).toBe(false);
    expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
    fireEvent.contextMenu(within(panel).getByRole('button', { name: rowNamed('Jita IV') }));
    expect(
      await screen.findByRole('menuitem', { name: 'Set what is rich here' })
    ).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Copy template' })).toBeInTheDocument();
  });

  it('copies a colony template from the ⋮ menu, and a press on its hint leaves the row alone', async () => {
    const written: string[] = [];
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    const user = userEvent.setup();
    configureClipboard(async (text) => {
      written.push(text);
    });
    const toggle = within(panel).getByRole('button', { name: rowNamed('Jita IV') });
    const expanded = toggle.getAttribute('aria-expanded');
    await user.click(within(panel).getByRole('button', { name: /^More actions for / }));
    await user.click(await screen.findByText(/^In game: Templates/));
    expect(toggle).toHaveAttribute('aria-expanded', expanded);
    await user.click(screen.getByRole('menuitem', { name: 'Copy template' }));
    expect((await screen.findAllByText('Template copied')).length).toBeGreaterThan(0);
    expect(JSON.parse(written[0])).toMatchObject({ CmdCtrLv: 3, Diam: 10_000, Pln: 11 });
    expect(written[0]).toContain('"Diam":10000.0,');
    configureClipboard(null);
  });

  it('flags a colony whose extractors are all past the efficient window as needing a look', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json({
          ...decayedDetailPayload,
          pins: [...decayedDetailPayload.pins, launchpadPin],
        })
      )
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(panel).toHaveAttribute('data-colony-status', 'needs-look');
    expect(groupOf(panel)).toMatch(/^Quick wins/);
    expect(
      within(panel).getByRole('button', { name: /^Jita IV.*Any time.*Restart the extractor/ })
    ).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: /Stopped/ })).not.toBeInTheDocument();
  });

  it('leaves a colony one day into its program healthy, not needing a look', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json({
          ...agedDetailPayload,
          pins: [...agedDetailPayload.pins, launchpadPin],
        })
      )
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(panel).toHaveAttribute('data-colony-status', 'healthy');
    expect(groupOf(panel)).toMatch(/^Quick wins/);
    expect(
      within(panel).getByRole('button', {
        name: /^Jita IV.*Any time.*Add 1 Felsic Magma extractor/,
      })
    ).toBeInTheDocument();
  });

  it('names each extractor by its product, with a link to how it is made, not by the extractor pin type', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json(decayedDetailPayload)
      )
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(detailItem(panel, 'Felsic Magma')).toHaveTextContent(/Stops in .*1 head/);
    expect(within(panel).getByRole('link', { name: 'How is it made?' })).toHaveAttribute(
      'href',
      `/planetary-industry/map?product=${PRODUCT_ID}`
    );
    expect(within(panel).queryByText(/Extractor Control Unit/)).not.toBeInTheDocument();
  });

  it('groups factory pins into one Production row per schematic, with a facility count', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json(roleCardsDetailPayload)
      )
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(within(panel).getByText('2× Bacteria')).toBeInTheDocument();
  });

  it('shows an unknown status rather than a confident Healthy when a colony detail failed to load', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () => HttpResponse.error())
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(panel).toHaveAttribute('data-colony-status', 'unknown');
    expect(
      within(panel).getByRole('button', { name: /^Jita IV.*No details yet/ })
    ).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: /Restart in / })).not.toBeInTheDocument();
  });

  it('says how to load the buildings of a colony with no pin data', async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () => HttpResponse.error())
    );
    await renderIndustryRoutes();
    const panel = await colonyPanelFor('Jita IV');
    expect(within(panel).getByText("Refresh to load this colony's buildings.")).toBeInTheDocument();
    expect(within(panel).queryByRole('definition')).not.toBeInTheDocument();
  });

  it("lists an alt's colonies under All characters, even one never opened, and remembers the choice", async () => {
    const ALT_ID = 92;
    const ALT_PLANET_ID = 40000002;
    const altPlanetsFetch = vi.fn();
    await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
    server.use(
      http.get(`${ESI}/characters/${ALT_ID}/planets`, () => {
        altPlanetsFetch();
        return HttpResponse.json([
          { ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID },
        ]);
      }),
      http.get(`${ESI}/characters/${ALT_ID}/planets/${ALT_PLANET_ID}`, () =>
        HttpResponse.json(detailPayload)
      )
    );

    const { unmount } = await renderIndustryRoutes();
    await settled();
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);

    const altRow = rowNamed(`Planet #${ALT_PLANET_ID}`);
    expect(await screen.findByRole('button', { name: altRow })).toHaveTextContent('Alt Two');
    expect(screen.getByRole('button', { name: rowNamed('Jita IV') })).toHaveTextContent(
      'Pilot One'
    );
    await waitFor(() => expect(altPlanetsFetch).toHaveBeenCalled());

    unmount();
    useCharacterFilterPicks.setState({ hydrated: false });
    await renderIndustryRoutes();
    expect(await screen.findByRole('button', { name: altRow })).toHaveTextContent('Alt Two');
    expect(await scopePicker()).toHaveAccessibleName(/^All characters · 2/);

    await pickScope(user, /^This character/);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: altRow })).not.toBeInTheDocument()
    );
  });

  it('plans with every character’s planets under All characters, and sets an alt’s customs as its own', async () => {
    const ALT_ID = 92;
    const ALT_PLANET_ID = 40000002;
    await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json(plannableDetailPayload)
      ),
      http.get(`${ESI}/characters/${ALT_ID}/planets`, () =>
        HttpResponse.json([
          { ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID },
          { ...planetsPayload[0], owner_id: ALT_ID },
        ])
      ),
      http.get(`${ESI}/characters/${ALT_ID}/planets/:planet`, () =>
        HttpResponse.json(plannableDetailPayload)
      )
    );
    window.history.pushState({}, '', '/planetary-industry/plan');
    await renderIndustryRoutes();
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);

    const line = await screen.findByTestId('pi-price-line');
    await user.click(await within(line).findByRole('button', { name: /customs$/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Planets and customs' });
    expect(await within(dialog).findAllByRole('checkbox')).toHaveLength(3);
    const rate = within(dialog).getByRole('textbox', { name: /Jita IV \(Alt Two\)/ });
    await user.clear(rate);
    await user.type(rate, '7');
    await user.tab();
    await waitFor(async () =>
      expect((await db.settings.get(SYNCED_PI_COLONY_CUSTOMS_KEY))?.value).toEqual({
        [ALT_ID]: { [PLANET_ID]: 0.07 },
      })
    );
    await waitFor(() => expect(rate).toHaveValue('7'));
  });

  it.each(['plan', 'map'])('offers the character picker on %s', async (tab) => {
    await addAlt(92, 'Alt Two', [PLANETS_SCOPE]);
    window.history.pushState({}, '', `/planetary-industry/${tab}`);
    await renderIndustryRoutes();
    expect(await scopePicker()).toHaveAccessibleName(/^This character/);
  });

  it('starts on All characters for a pilot who had alts shown before', async () => {
    await addAlt(92, 'Alt Two', ['esi-skills.read_skills.v1']);
    await db.settings.put({ key: PI_COLONIES_SHOW_ALTS_KEY, value: true });
    await renderIndustryRoutes();
    expect(await scopePicker()).toHaveAccessibleName(/^All characters · 2/);
  });

  it('skips an alt without the planets scope: no ESI call, no re-auth banner', async () => {
    const SCOPELESS_ID = 93;
    const scopelessFetch = vi.fn();
    await addAlt(SCOPELESS_ID, 'Scopeless Alt', ['esi-skills.read_skills.v1']);
    server.use(
      http.get(`${ESI}/characters/${SCOPELESS_ID}/planets`, () => {
        scopelessFetch();
        return HttpResponse.json({ error: 'missing scope' }, { status: 403 });
      })
    );

    await renderIndustryRoutes();
    await settled();
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);

    expect(scopelessFetch).not.toHaveBeenCalled();
    expect(screen.getByText('Skipped, no planetary access: Scopeless Alt.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Switch to Scopeless Alt' })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/: log in again$/)).not.toBeInTheDocument();
  });

  it('shows the page banner for a planets refusal another reader recorded', async () => {
    useAuthFailure.getState().reportRequestFailure(CHAR_ID, 'getCharacterPlanets');
    await renderIndustryRoutes();
    expect(await screen.findByText(/: log in again$/)).toBeInTheDocument();
    expect(screen.getAllByText(/: log in again$/)).toHaveLength(1);
  });

  it('keeps the colony view on the default tab, with no URL param needed', async () => {
    await renderIndustryRoutes();
    await colonyPanelFor('Jita IV');
    expect(screen.getByRole('tab', { name: /^Colonies/ })).toHaveAttribute('aria-selected', 'true');
    expect(window.location.search).toBe('');
  });

  it('shows a count on the Colonies tab when a colony needs a look', async () => {
    await renderIndustryRoutes();
    await colonyPanelFor('Jita IV');
    const tab = screen.getByRole('tab', { name: /^Colonies/ });
    expect(tab.textContent).toMatch(/^Colonies\s*\d+$/);
  });

  it('opens the planner on the Plan tab and records it in the URL', async () => {
    const user = userEvent.setup({ delay: null });
    await renderIndustryRoutes();
    await settled();

    await user.click(screen.getByRole('tab', { name: 'Plan' }));

    await user.click(await screen.findByRole('button', { name: 'Make a product' }));
    await screen.findByRole('heading', { name: GOAL_HEADING });
    expect(window.location.pathname).toBe('/planetary-industry/plan');
    expect(rowStatuses()).toEqual([]);
  });

  it('seeds a goal from the Industry "PI Plan" link and clears ?type=', async () => {
    window.history.pushState({}, '', `/planetary-industry/plan?type=${TRANSMITTER}`);
    await renderIndustryRoutes();

    expect(await screen.findByLabelText(`${TRANSMITTER_NAME} per day`)).toHaveValue('10');
    expect(screen.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true');
    await waitFor(() => expect(window.location.search).toBe(`?goals=${TRANSMITTER}%3A10`));
  });

  it("keeps a goal's item actions and Remove behind a visible ⋮", async () => {
    window.history.pushState({}, '', `/planetary-industry/plan?goals=${TRANSMITTER}:10`);
    await renderIndustryRoutes();
    await screen.findByLabelText(`${TRANSMITTER_NAME} per day`);
    expect(
      screen.queryByRole('button', { name: `Remove ${TRANSMITTER_NAME}` })
    ).not.toBeInTheDocument();

    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: `More actions for ${TRANSMITTER_NAME}` }));
    expect(await screen.findByRole('menuitem', { name: 'View in Market' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: `Remove ${TRANSMITTER_NAME}` }));
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it('drops a ?type= the planner cannot plan rather than seeding it', async () => {
    window.history.pushState({}, '', '/planetary-industry/plan?type=2268');
    await renderIndustryRoutes();

    await waitFor(() => expect(window.location.search).toBe(''));
    expect(screen.queryByLabelText(/per day$/)).not.toBeInTheDocument();
  });

  it('opens the colony a ?colony= link names on the Colonies tab', async () => {
    window.history.pushState({}, '', `/planetary-industry/colonies?colony=${PLANET_ID}`);
    await renderIndustryRoutes();

    const button = await screen.findByRole('button', { name: rowNamed('Jita IV') });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(button).toHaveFocus());
  });

  it('flashes the colony a ?highlight= link names, then drops the param', async () => {
    window.history.pushState({}, '', `/planetary-industry/colonies?highlight=${PLANET_ID}`);
    await renderIndustryRoutes();

    const button = await screen.findByRole('button', { name: rowNamed('Jita IV') });
    const row = colonyOf(button);
    expect(row).toHaveClass('row-pulse');
    expect(row).toHaveAttribute('data-row-key', String(PLANET_ID));
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it("answers the URL's goals over the colony, with its customs and what they need", async () => {
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
        HttpResponse.json(plannableDetailPayload)
      )
    );
    window.history.pushState({}, '', `/planetary-industry/plan?goals=${WATER}:24`);
    await renderIndustryRoutes();
    const user = userEvent.setup({ delay: null });

    await screen.findByRole('heading', { name: GOAL_HEADING });
    expect(screen.getByLabelText(`${WATER_NAME} per day`)).toHaveValue('24');
    expect(await screen.findByText(/^[\d,]+ of 24 a day$/)).toBeInTheDocument();
    await user.click(
      await screen.findByRole('button', { name: new RegExp(`^Everything ${WATER_NAME} needs`) })
    );
    expect(
      screen.getByRole('table', { name: `Everything ${WATER_NAME} needs` })
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Planets and customs/ }));
    await user.click(screen.getByRole('button', { name: 'Change planets or customs' }));
    const dialog = await screen.findByRole('dialog', { name: 'Planets and customs' });
    expect(
      within(dialog).getByRole('textbox', { name: 'Customs for all of Jita, percent' })
    ).toHaveValue('6');
  });

  it('lists a colony it cannot cost, left out with the reason', async () => {
    window.history.pushState({}, '', `/planetary-industry/plan?goals=${WATER}:24`);
    await renderIndustryRoutes();

    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole('button', { name: /^Planets and customs.*0 of 1/ }));
    expect(screen.getByText(/Left out: links not measured/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change planets or customs' }));
    const dialog = await screen.findByRole('dialog', { name: 'Planets and customs' });
    expect(within(dialog).getByRole('checkbox', { name: /^Jita IV/ })).toBeDisabled();
  });

  it('falls back to the default tab rather than crashing on a tab it does not know', async () => {
    server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
    window.history.pushState({}, '', '/planetary-industry/nonsense?type=not-a-number');
    await renderIndustryRoutes();
    await screen.findByRole('heading', { name: 'Best to build on one planet' });
    expect(screen.getByRole('tab', { name: 'Plan' })).toHaveAttribute('aria-selected', 'true');
  });

  it('lists the tabs in Colonies, Plan, Map order', async () => {
    window.history.pushState({}, '', '/planetary-industry/plan');
    render(<App />);
    await screen.findByRole('group', { name: PICKER });
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      expect.stringMatching(/^Colonies/),
      'Plan',
      'Map',
    ]);
  });

  it('opens on Colonies, without showing Plan first, when the pilot has colonies', async () => {
    window.history.pushState({}, '', '/planetary-industry');
    render(<App />);
    expect(screen.queryByRole('group', { name: PICKER })).toBeNull();
    await screen.findByRole('tab', { name: /^Colonies/, selected: true });
    expect(screen.queryByRole('group', { name: PICKER })).toBeNull();
    expect(window.location.pathname).toBe('/planetary-industry/colonies');
  });

  it('opens on Plan when the pilot has no colonies', async () => {
    server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
    window.history.pushState({}, '', '/planetary-industry');
    render(<App />);
    await screen.findByRole('group', { name: PICKER });
    expect(window.location.pathname).toBe('/planetary-industry/plan');
  });

  it.each([
    [true, 'colonies'],
    [false, 'plan'],
  ])(
    'with only an alt holding colonies and show-alts=%s, opens on %s',
    async (showAlts, landed) => {
      server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
      const ALT_ID = 92;
      const ALT_PLANET_ID = 40000002;
      await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
      await db.esiCache.put({
        characterId: ALT_ID,
        key: 'planets',
        value: [{ ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID }],
        fetchedAt: Date.now(),
      });
      await db.esiCache.put({
        characterId: ALT_ID,
        key: `planet:${ALT_PLANET_ID}`,
        value: detailPayload,
        fetchedAt: Date.now(),
      });
      await db.settings.put({ key: PI_COLONIES_SHOW_ALTS_KEY, value: showAlts });
      window.history.pushState({}, '', '/planetary-industry');
      render(<App />);
      await screen.findByRole('tab', {
        name: landed === 'plan' ? 'Plan' : /^Colonies/,
        selected: true,
      });
      expect(window.location.pathname).toBe(`/planetary-industry/${landed}`);
    }
  );

  it('waits for alts never read here before choosing the first tab under All characters', async () => {
    const ALT_ID = 92;
    const ALT_PLANET_ID = 40000002;
    await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
    server.use(
      http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])),
      http.get(`${ESI}/characters/${ALT_ID}/planets`, () =>
        HttpResponse.json([{ ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID }])
      ),
      http.get(`${ESI}/characters/${ALT_ID}/planets/${ALT_PLANET_ID}`, () =>
        HttpResponse.json(detailPayload)
      )
    );
    window.history.pushState({}, '', '/planetary-industry?scope=all');
    render(<App />);
    await screen.findByRole('tab', { name: /^Colonies/, selected: true });
  });

  it('keeps an explicit /plan path on Plan even when the pilot has colonies', async () => {
    window.history.pushState({}, '', '/planetary-industry/plan');
    render(<App />);
    await screen.findByRole('group', { name: PICKER });
    expect(window.location.pathname).toBe('/planetary-industry/plan');
  });

  it('opens Plan on "Improve my planets" when the pilot has colonies', async () => {
    window.history.pushState({}, '', '/planetary-industry/plan');
    await renderIndustryRoutes();
    const option = await screen.findByRole('button', { name: 'Improve my planets' });
    expect(option).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { name: GOAL_HEADING })).not.toBeInTheDocument();
  });

  it('opens Plan on "Best to build" when there are no colonies', async () => {
    server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
    window.history.pushState({}, '', '/planetary-industry/plan');
    await renderIndustryRoutes();
    const option = await screen.findByRole('button', { name: 'Best to build' });
    expect(option).toHaveAttribute('aria-pressed', 'true');
  });

  it('restores the question from ?q= on load', async () => {
    window.history.pushState({}, '', '/planetary-industry/plan?q=find-best');
    await renderIndustryRoutes();
    const option = await screen.findByRole('button', { name: 'Best to build' });
    expect(option).toHaveAttribute('aria-pressed', 'true');
  });

  it('ignores a junk ?q= and opens on the default question', async () => {
    window.history.pushState({}, '', '/planetary-industry/plan?q=bogus');
    await renderIndustryRoutes();
    const option = await screen.findByRole('button', { name: 'Improve my planets' });
    expect(option).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens Planets and customs on #customs, and a pick writes ?q= and drops the hash', async () => {
    const user = userEvent.setup({ delay: null });
    window.history.pushState({}, '', '/planetary-industry/plan#customs');
    await renderIndustryRoutes();
    const dialog = await screen.findByRole('dialog', { name: 'Planets and customs' });
    const popped = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true })
    );
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await popped;
    await screen.findByRole('heading', { name: GOAL_HEADING });
    await user.click(screen.getByRole('button', { name: 'Best to build' }));
    expect(window.location.search).toBe('?q=find-best');
    expect(window.location.hash).toBe('');
    expect(screen.queryByRole('heading', { name: GOAL_HEADING })).not.toBeInTheDocument();
  });

  it('writes the picked question to ?q= without adding history entries', async () => {
    const user = userEvent.setup({ delay: null });
    window.history.pushState({}, '', '/planetary-industry/plan');
    const before = window.history.length;
    await renderIndustryRoutes();
    await user.click(await screen.findByRole('button', { name: 'Best to build' }));
    expect(window.location.search).toBe('?q=find-best');
    expect(window.history.length).toBe(before);
  });

  it('opens a ?goals= link on Make a product, with no picker choice needed', async () => {
    window.history.pushState({}, '', `/planetary-industry/plan?goals=${WATER}:24`);
    await renderIndustryRoutes();
    await screen.findByRole('heading', { name: GOAL_HEADING });
    expect(screen.getByRole('button', { name: 'Make a product' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByLabelText(`${WATER_NAME} per day`)).toHaveValue('24');
  });

  it('opens the 60-second explainer from "New to PI?" on every tab', async () => {
    const user = userEvent.setup({ delay: null });
    window.history.pushState({}, '', '/planetary-industry/colonies');
    await renderIndustryRoutes();
    await user.click(await screen.findByRole('button', { name: 'New to PI?' }));
    expect(
      await screen.findByRole('dialog', { name: /New to PI\? The 60-second explainer/ })
    ).toBeInTheDocument();
    expect(screen.getByText('Skyhook (nullsec only)')).toBeInTheDocument();
  });

  describe('with hub prices unavailable', () => {
    const NOTICE = 'Prices unavailable right now';
    const defaultPrices = vi.mocked(loadPlanPrices).getMockImplementation();
    beforeEach(() => {
      vi.mocked(loadPlanPrices).mockImplementation(async () => ({
        prices: {},
        buyPrices: {},
        unpriced: [],
        failed: true,
        fetchedAt: new Date(),
      }));
    });
    afterEach(() => {
      if (defaultPrices) vi.mocked(loadPlanPrices).mockImplementation(defaultPrices);
    });

    it('says so on Plan, with no zero figures', async () => {
      window.history.pushState({}, '', '/planetary-industry/plan');
      await renderIndustryRoutes();
      expect(await screen.findByText(NOTICE)).toBeInTheDocument();
      expect(await screen.findByText(/^Ranks by ISK, so it needs prices/)).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(/\d[KMB]?\/day/);
    });

    it('says so on Map instead of drawing without it', async () => {
      window.history.pushState({}, '', '/planetary-industry/map');
      await renderIndustryRoutes();
      expect(await screen.findByText(NOTICE)).toBeInTheDocument();
    });

    it('says so on Colonies, keeps the status rows, and shows no ISK/day', async () => {
      await renderIndustryRoutes();
      expect(await screen.findByText(NOTICE)).toBeInTheDocument();
      const button = screen.getByRole('button', { name: rowNamed('Jita IV') });
      expect(colonyOf(button)).toHaveAttribute('data-colony-status', 'stopped');
      expect(button).toHaveTextContent('Restart the extractor');
      await waitFor(() => expect(document.body).not.toHaveTextContent(/\/day/));
    });
  });

  describe('when ESI does not answer the planets read (issue #2691)', () => {
    const NOTICE = "ESI didn't answer";
    const down = () =>
      http.get(`${ESI}/characters/${CHAR_ID}/planets`, () =>
        HttpResponse.json({ error: 'unavailable' }, { status: 503 })
      );

    it.each([
      ['plan', '/planetary-industry/plan'],
      ['map', '/planetary-industry/map'],
      ['colonies', '/planetary-industry/colonies'],
    ])('says so on %s, never "no colonies", and Retry re-reads', async (_tab, path) => {
      server.use(down());
      window.history.pushState({}, '', path);
      const user = userEvent.setup({ delay: null });
      await renderIndustryRoutes();
      expect(await screen.findByText(NOTICE, {}, { timeout: 15_000 })).toBeInTheDocument();
      expect(screen.queryByText('No colonies yet')).toBeNull();
      expect(screen.queryByText(/no colonies yet/i)).toBeNull();
      expect(
        screen.queryByText(/Couldn't load this character's planetary colonies yet/)
      ).toBeNull();
      if (_tab === 'map') {
        expect(await screen.findByRole('heading', { name: MAP_HEADING })).toBeInTheDocument();
      }

      server.resetHandlers();
      await user.click(screen.getByRole('button', { name: 'Retry' }));
      await waitFor(() => expect(screen.queryByText(NOTICE)).toBeNull(), { timeout: 15_000 });
    });

    it('keeps a warm cache on screen instead of the notice', async () => {
      await db.esiCache.put({
        characterId: CHAR_ID,
        key: 'planets',
        value: planetsPayload,
        fetchedAt: 1234,
      });
      server.use(down());
      await renderIndustryRoutes();
      await colonyPanelFor('Jita IV');
      expect(screen.queryByText(NOTICE)).toBeNull();
    });

    it('still says "no colonies" for an answer that really is empty', async () => {
      server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
      await renderIndustryRoutes();
      expect(await screen.findByText('No colonies yet')).toBeInTheDocument();
      expect(screen.queryByText(NOTICE)).toBeNull();
    });
  });

  describe('the extractor alert offer', () => {
    const offer = () => screen.queryByRole('button', { name: 'Alert me' });

    beforeEach(() => {
      vi.mocked(webPushSupport).mockReturnValue('supported');
      vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn() });
      useNotificationPromptState.setState({
        value: DEFAULT_NOTIFICATION_PROMPT_STATE,
        hydrated: false,
      });
      server.use(
        http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
          HttpResponse.json(agedDetailPayload)
        )
      );
    });
    afterEach(() => {
      vi.mocked(webPushSupport).mockReturnValue('unsupported');
      vi.unstubAllGlobals();
    });

    it('sits after the colony list on Colonies', async () => {
      await renderIndustryRoutes();
      const button = await screen.findByRole('button', { name: 'Alert me' });
      const colony = colonyOf(screen.getByRole('button', { name: rowNamed('Jita IV') }));
      expect(
        colony.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it.each(['plan', 'map'])('is absent on the %s tab', async (tab) => {
      window.history.pushState({}, '', `/planetary-industry/${tab}`);
      await renderIndustryRoutes();
      await screen.findByRole('tab', { selected: true });
      expect(offer()).toBeNull();
    });

    it('is absent for a visitor', async () => {
      await db.characters.clear();
      await db.tokens.clear();
      await db.settings.clear();
      await renderIndustryRoutes();
      await screen.findByRole('tab', { name: 'Colonies' });
      expect(offer()).toBeNull();
    });

    it('is absent when the planets read failed', async () => {
      server.use(
        http.get(`${ESI}/characters/${CHAR_ID}/planets`, () =>
          HttpResponse.json({}, { status: 500 })
        )
      );
      await renderIndustryRoutes();
      await screen.findByRole('tab', { name: 'Colonies' });
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Refresh' })).not.toHaveAttribute('aria-disabled')
      );
      expect(offer()).toBeNull();
    });
  });

  it('asks how it is made on the Map tab', async () => {
    window.history.pushState({}, '', '/planetary-industry/map');
    await renderIndustryRoutes();
    expect(await screen.findByRole('heading', { name: MAP_HEADING })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('The PI map is coming')).toBeNull();
  });

  describe("a product's PI detail is a URL (?product=)", () => {
    const BIOFUELS = 2396;
    const shown = (name: string) => screen.findByRole('heading', { level: 3, name });
    const currentRow = () =>
      within(screen.getByTestId('pi-map-list')).getByRole('button', { current: true });
    const listed = (name: RegExp) =>
      within(screen.getByTestId('pi-map-list')).getByRole('button', { name });

    it('opens the Map with that product in the page, and a reload reopens it', async () => {
      window.history.pushState({}, '', `/planetary-industry/map?product=${BIOFUELS}`);
      const first = await renderIndustryRoutes();
      expect(await shown('Biofuels')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Map' })).toHaveAttribute('aria-selected', 'true');
      first.unmount();
      await renderIndustryRoutes();
      expect(await shown('Biofuels')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('carries View in Market and Show info on the product name', async () => {
      window.history.pushState({}, '', `/planetary-industry/map?product=${BIOFUELS}`);
      await renderIndustryRoutes();
      fireEvent.contextMenu(await shown('Biofuels'));
      expect(await screen.findByRole('menuitem', { name: 'Show info' })).toBeInTheDocument();
      await userEvent
        .setup({ delay: null })
        .click(screen.getByRole('menuitem', { name: 'View in Market' }));
      await waitFor(() => expect(window.location.pathname).toBe('/market/browser'));
    });

    it('returns on Back: a product pick pushes the entry, Back pops it', async () => {
      const user = userEvent.setup({ delay: null });
      window.history.pushState({}, '', '/planetary-industry/map');
      await renderIndustryRoutes();
      await screen.findByRole('heading', { name: MAP_HEADING });
      const before = currentRow().textContent;
      expect(before).not.toMatch(/^Biofuels/);
      await user.click(listed(/^Biofuels/));
      expect(await shown('Biofuels')).toBeInTheDocument();
      expect(window.location.search).toBe(`?product=${BIOFUELS}`);
      window.history.back();
      await waitFor(() => expect(currentRow().textContent).toBe(before));
      expect(window.location.pathname).toBe('/planetary-industry/map');
      expect(window.location.search).toBe('');
    });

    it.each(['999999999', 'abc', '-1'])('ignores a junk product id (%s)', async (junk) => {
      window.history.pushState({}, '', `/planetary-industry/map?product=${junk}`);
      await renderIndustryRoutes();
      expect(await screen.findByRole('heading', { name: MAP_HEADING })).toBeInTheDocument();
      await waitFor(() => expect(window.location.search).not.toContain('product'));
      expect(currentRow()).toBeInTheDocument();
    });

    it('keeps ?q= beside ?product= when a product is picked', async () => {
      const user = userEvent.setup({ delay: null });
      window.history.pushState({}, '', '/planetary-industry/map?q=find-best');
      await renderIndustryRoutes();
      await screen.findByRole('heading', { name: MAP_HEADING });
      await user.click(listed(/^Biofuels/));
      await waitFor(() => expect(window.location.search).toBe(`?q=find-best&product=${BIOFUELS}`));
    });

    it('ignores a junk product id beside ?q=, keeping ?q=', async () => {
      window.history.pushState({}, '', '/planetary-industry/map?q=find-best&product=abc');
      await renderIndustryRoutes();
      expect(await screen.findByRole('heading', { name: MAP_HEADING })).toBeInTheDocument();
      await waitFor(() => expect(window.location.search).toBe('?q=find-best'));
    });

    it('drops ?product= when a tab switch leaves the Map', async () => {
      const user = userEvent.setup({ delay: null });
      window.history.pushState({}, '', `/planetary-industry/map?product=${BIOFUELS}`);
      await renderIndustryRoutes();
      await shown('Biofuels');
      await user.click(screen.getByRole('tab', { name: /^Colonies/ }));
      await waitFor(() => expect(window.location.pathname).toBe('/planetary-industry/colonies'));
      await waitFor(() => expect(window.location.search).not.toContain('product'));
    });

    it('sends ?planet= to Colonies with what is rich on that planet', async () => {
      window.history.pushState({}, '', `/planetary-industry/map?planet=${PLANET_ID}`);
      await renderIndustryRoutes();
      expect(
        await screen.findByRole('dialog', { name: 'What is rich on Jita IV?' })
      ).toBeInTheDocument();
      expect(window.location.pathname).toBe('/planetary-industry/colonies');
      expect(window.location.search).toBe(`?planet=${PLANET_ID}`);
    });

    it("drops a ?planet= that is not one of the pilot's planets, so Map stays reachable", async () => {
      window.history.pushState({}, '', '/planetary-industry/map?planet=99');
      await renderIndustryRoutes();
      await waitFor(() => expect(window.location.pathname).toBe('/planetary-industry/colonies'));
      await waitFor(() => expect(window.location.search).toBe(''));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('redirects the retired Advisor URL to Colonies, with no Advisor left on the page', async () => {
    window.history.pushState({}, '', '/planetary-industry/advisor');
    render(<App />);
    await colonyPanelFor('Jita IV');
    expect(window.location.pathname).toBe('/planetary-industry/colonies');
    expect(screen.queryByRole('heading', { name: 'Advisor' })).toBeNull();
    expect(screen.queryByText('Advisor')).toBeNull();
  });

  it.each(['colonies', 'plan', 'map'])(
    'puts the price line, with the Sell at picker, at the foot of the %s tab',
    async (tab) => {
      window.history.pushState({}, '', `/planetary-industry/${tab}`);
      await renderIndustryRoutes();
      const line = await screen.findByTestId('pi-price-line');
      expect(line).toHaveTextContent(/Est\. at .+ prices/);
      expect(
        within(line).getByRole('button', { name: /, Where do you sell\?$/ })
      ).toBeInTheDocument();
    }
  );

  it.each(['colonies', 'plan', 'map'])(
    'opens Planets and customs from the price line without leaving the %s tab',
    async (tab) => {
      server.use(
        http.get(`${ESI}/characters/${CHAR_ID}/planets/${PLANET_ID}`, () =>
          HttpResponse.json(plannableDetailPayload)
        )
      );
      window.history.pushState({}, '', `/planetary-industry/${tab}`);
      await renderIndustryRoutes();
      const user = userEvent.setup({ delay: null });
      const line = await screen.findByTestId('pi-price-line');
      await user.click(await within(line).findByRole('button', { name: /customs$/ }));
      const dialog = await screen.findByRole('dialog', { name: 'Planets and customs' });
      const rate = await within(dialog).findByRole('textbox', {
        name: 'Customs for all of Jita, percent',
      });
      await user.clear(rate);
      await user.type(rate, '12');
      await user.tab();
      await waitFor(() => expect(line.isConnected && line.textContent).toMatch(/12% customs/));
      expect(dialog).toBeInTheDocument();
      expect(window.location.pathname).toBe(`/planetary-industry/${tab}`);
      await user.click(within(dialog).getByRole('checkbox', { name: /^Jita IV/ }));
      await waitFor(() => expect(window.location.search).toContain(`off=${PLANET_ID}`));
      act(() => window.history.back());
      await waitFor(() => expect(dialog).not.toBeInTheDocument());
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
      expect(window.location.search).toContain(`off=${PLANET_ID}`);
    }
  );

  it('keeps the customs rate plain text when there is no colony to set it on', async () => {
    server.use(http.get(`${ESI}/characters/${CHAR_ID}/planets`, () => HttpResponse.json([])));
    window.history.pushState({}, '', '/planetary-industry/map');
    await renderIndustryRoutes();
    const line = await screen.findByTestId('pi-price-line');
    expect(line).toHaveTextContent(/customs/);
    expect(within(line).queryByRole('button', { name: /customs$/ })).not.toBeInTheDocument();
  });

  it('reads an alt with nothing cached as "not loaded yet", never as having no colonies', async () => {
    await addAlt(92, 'Unread Alt', [PLANETS_SCOPE]);
    await addAlt(93, 'Empty Alt', [PLANETS_SCOPE]);
    await db.esiCache.put({ characterId: 93, key: 'planets', value: [], fetchedAt: Date.now() });

    await renderIndustryRoutes();
    await settled();
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);

    expect(screen.getByText(/^Unread Alt: planets not loaded/)).toBeInTheDocument();
    expect(screen.getByText('No colonies: Empty Alt.')).toBeInTheDocument();
  });

  it('switches to an alt straight from the not-loaded list, staying on the page', async () => {
    await addAlt(92, 'Unread Alt', [PLANETS_SCOPE]);
    await addAlt(94, 'Other Unread', [PLANETS_SCOPE]);

    await renderIndustryRoutes();
    await colonyPanelFor('Jita IV');
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);

    expect(screen.getByRole('button', { name: 'Switch to Other Unread' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Switch to Unread Alt' }));

    await waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(92));
    expect(window.location.pathname).toContain('/planetary-industry');
  });

  it("switches to an alt from an alt's opened colony, making that colony its own", async () => {
    const ALT_ID = 92;
    const ALT_PLANET_ID = 40000002;
    await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
    await db.esiCache.put({
      characterId: ALT_ID,
      key: 'planets',
      value: [{ ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID }],
      fetchedAt: Date.now(),
    });

    server.use(
      http.get(`${ESI}/characters/${ALT_ID}/planets`, () =>
        HttpResponse.json([{ ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID }])
      ),
      http.get(`${ESI}/characters/${ALT_ID}/planets/${ALT_PLANET_ID}`, () =>
        HttpResponse.json(detailPayload)
      ),
      http.get(`${ESI}/characters/${ALT_ID}/skills`, () =>
        HttpResponse.json({ skills: [], total_sp: 0 })
      )
    );

    await renderIndustryRoutes();
    await settled();
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);
    const altPlanet = `Planet #${ALT_PLANET_ID}`;
    await openRow(altPlanet);
    await user.click(screen.getByRole('button', { name: 'Switch to Alt Two' }));

    await waitFor(() => expect(useActiveCharacter.getState().activeCharacterId).toBe(ALT_ID));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Switch to Alt Two' })).not.toBeInTheDocument()
    );
    await screen.findByRole('button', { name: new RegExp(`${altPlanet}.*Stopped`) });
    await openRow(altPlanet);
    expect(
      await screen.findByRole('link', { name: 'What else could it make?' })
    ).toBeInTheDocument();
    expect(window.location.pathname).toContain('/planetary-industry');
  });

  it("resolves an alt colony's unresolved planet and product names via a public lookup, not raw ids", async () => {
    const ALT_ID = 92;
    const ALT_PLANET_ID = 40000002;
    const ALT_PRODUCT_ID = 77_777;
    await addAlt(ALT_ID, 'Alt Two', [PLANETS_SCOPE]);
    server.use(
      sdeRecordJson('mapPlanets', ALT_PLANET_ID, {
        solarSystemID: AMARR_SYSTEM_ID,
        typeID: 11,
        celestialIndex: 3,
      }),
      sdeRecordJson('mapSolarSystems', AMARR_SYSTEM_ID, {
        name: { en: 'Amarr' },
        securityStatus: 1,
      }),
      http.post(`${ESI}/universe/names`, async ({ request }) => {
        const ids = (await request.json()) as number[];
        const withAltProduct: typeof NAMES = {
          ...NAMES,
          [ALT_PRODUCT_ID]: { name: 'Some Product', category: 'inventory_type' },
        };
        return HttpResponse.json(
          ids.filter((id) => withAltProduct[id]).map((id) => ({ id, ...withAltProduct[id] }))
        );
      })
    );
    await db.esiCache.put({
      characterId: ALT_ID,
      key: 'planets',
      value: [{ ...planetsPayload[0], planet_id: ALT_PLANET_ID, owner_id: ALT_ID }],
      fetchedAt: Date.now(),
    });
    await db.esiCache.put({
      characterId: ALT_ID,
      key: `planet:${ALT_PLANET_ID}`,
      value: {
        links: [],
        routes: [],
        pins: [
          {
            pin_id: 30,
            type_id: 2848,
            latitude: 0,
            longitude: 0,
            expiry_time: new Date(BASE_NOW + 5 * DAY_MS).toISOString(),
            extractor_details: {
              heads: [{ head_id: 1, latitude: 0, longitude: 0 }],
              product_type_id: ALT_PRODUCT_ID,
            },
          },
        ],
      },
      fetchedAt: Date.now(),
    });

    await renderIndustryRoutes();
    await settled();
    const user = userEvent.setup({ delay: null });
    await pickScope(user, /^All characters/);

    const altRow = await screen.findByRole('button', { name: /^(?!More actions).*Amarr III/ });
    expect(screen.queryByText(new RegExp(`Planet #${ALT_PLANET_ID}`))).not.toBeInTheDocument();

    await user.click(altRow);
    expect((await within(colonyOf(altRow)).findAllByText(/Some Product/)).length).toBeGreaterThan(
      0
    );
  });
});

describe('PlanetaryIndustry in Visitor mode', () => {
  async function signOut() {
    await db.characters.clear();
    await db.tokens.clear();
    await db.settings.delete(ACTIVE_CHARACTER_KEY);
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
  }

  it('plans with no Character and makes no authed ESI request', async () => {
    await signOut();
    probe.on = true;
    const stamp = (what: string) => probe.log.push(`${Math.round(performance.now())} ${what}`);
    db.characters.hook('creating', (_key, row) => {
      stamp(`created ${row.characterId} during ${expect.getState().currentTestName}`);
    });
    const unsubscribe = useActiveCharacter.subscribe((state) =>
      stamp(`store ${state.activeCharacterId} ${state.hydrated}`)
    );
    onTestFailed(() => console.warn(['PROBE', ...probe.log].join('\n')));
    const authed: string[] = [];
    server.events.on('request:start', ({ request }) => {
      if (/esi\.evetech\.net\/characters\//.test(request.url)) authed.push(request.url);
    });
    window.history.pushState({}, '', '/planetary-industry/plan');
    await renderIndustryRoutes();

    await screen.findByRole('heading', { name: 'Best to build on one planet' });
    stamp(`heading found, path ${window.location.pathname}`);
    expect(await screen.findByTestId('pi-price-line')).toHaveTextContent(/% customs \(assumed\)/);
    probe.on = false;
    unsubscribe();
    server.events.removeAllListeners();
    expect(authed).toEqual([]);
  });

  it('shows the log-in card in place of the colonies', async () => {
    await signOut();
    window.history.pushState({}, '', '/planetary-industry/colonies');
    await renderIndustryRoutes();

    expect(await screen.findByText(/Log in to see your colonies/)).toBeInTheDocument();
  });
});
