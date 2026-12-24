import type { Page } from '@playwright/test';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const JITA = 30000142;
const TAMA = 30002813;
const RIFTER = 587;
const KILL_ID = 140719893;
const KILL_HASH = '3fd0427507363b56febaa6d4b59d30fa3eb59eae';

export const KILLMAIL_PATH = `./?info=killmail-${KILL_ID}-${KILL_HASH}`;
export const NEARBY_KILLS_PATH = `${KILLMAIL_PATH}&infoTab=nearby`;

const RIFTER_DNA = `${RIFTER}:2873;3:438;1:5973;1:447;1:2048;1:1541;1:200;400::`;

const BATTLE_WHEN = new Date(Date.now() - 2 * HOUR_MS)
  .toISOString()
  .slice(0, 16)
  .replace('T', '-')
  .replace(':', '');

export const STREAM_PAGES: readonly { name: string; path: string; shows: RegExp }[] = [
  { name: 'killmail', path: KILLMAIL_PATH, shows: /Rifter/ },
  { name: 'kills nearby', path: NEARBY_KILLS_PATH, shows: /Oren Hale/ },
  {
    name: 'battle',
    path: `./battle/Tama/${BATTLE_WHEN}?sides=98000102_99000001`,
    shows: /ISK destroyed/i,
  },
  { name: 'item', path: `./?info=type-${RIFTER}`, shows: /Rifter/ },
  { name: 'place', path: `./?info=place-${JITA}`, shows: /Jita/ },
  { name: 'alliance', path: './?info=alliance-99000001', shows: /Stream Alliance/ },
  { name: 'fit', path: `./share/fitting?fit=${encodeURIComponent(RIFTER_DNA)}`, shows: /Rifter/ },
  { name: 'star-map', path: './share/map?colorBy=shipKills', shows: /Ship and pod kills/i },
  {
    name: 'star-map-system',
    path: `./share/map?colorBy=shipKills&system=${TAMA}`,
    shows: /Tama/,
  },
  {
    name: 'star-map-area',
    path: `./share/map?colorBy=shipKills&area=${TAMA}&areaJumps=3`,
    shows: /Ship and pod kills/i,
  },
  { name: 'character', path: './?info=character-95000001', shows: /Vale Orin/ },
  { name: 'corporation', path: './?info=corporation-98000101', shows: /Dusk Freight Union/ },
  { name: 'skill', path: './?info=skill-3327', shows: /Spaceship Command/ },
  { name: 'faction', path: './?info=faction-500001', shows: /Caldari State/ },
  {
    name: 'variations',
    path: './market/browser?type=587&hub=jita&browser.itemTab=variations',
    shows: /Rifter/,
  },
  { name: 'travel-map', path: `./travel/map?system=${TAMA}&view=3d`, shows: /Tama/ },
  {
    name: 'warzone',
    path: './travel/faction-warfare?war=amarr-minmatar',
    shows: /Closest to capture/i,
  },
  { name: 'insurgency', path: './travel/faction-warfare?war=guristas', shows: /Race to win/i },
  { name: 'route', path: `./travel/route?from=${JITA}&to=${TAMA}`, shows: /Tama/ },
  { name: 'order-book', path: './market/browser?type=587&hub=jita', shows: /Rifter/ },
  {
    name: 'price-history',
    path: './market/browser?type=587&hub=jita&browser.itemTab=history',
    shows: /Median/,
  },
];

const NAMES: Record<number, [string, string]> = {
  95000001: ['Vale Orin', 'character'],
  95000002: ['Kessa Thorn', 'character'],
  98000101: ['Dusk Freight Union', 'corporation'],
  98000102: ['Tama Night Watch', 'corporation'],
  99000001: ['Stream Alliance', 'alliance'],
};

function killmail() {
  const item = (item_type_id: number, flag: number, dropped = false) => ({
    item_type_id,
    flag,
    singleton: 0,
    [dropped ? 'quantity_dropped' : 'quantity_destroyed']: 1,
  });
  return {
    killmail_id: KILL_ID,
    killmail_time: new Date(Date.now() - 2 * HOUR_MS).toISOString(),
    solar_system_id: TAMA,
    victim: {
      character_id: 95000001,
      corporation_id: 98000101,
      alliance_id: 99000001,
      ship_type_id: RIFTER,
      damage_taken: 5120,
      items: [
        item(2873, 27),
        item(2873, 28, true),
        item(2873, 29),
        item(438, 19),
        item(5973, 20, true),
        item(447, 21),
        item(2048, 11),
        item(1541, 12, true),
      ],
    },
    attackers: [
      {
        character_id: 95000002,
        corporation_id: 98000102,
        damage_done: 5120,
        final_blow: true,
        security_status: -2.1,
        ship_type_id: RIFTER,
        weapon_type_id: 2873,
      },
    ],
  };
}

function history() {
  return Array.from({ length: 365 }, (_, i) => {
    const average = 420_000 + 60_000 * Math.sin(i / 30) + 9_000 * Math.sin(i * 1.7);
    return {
      date: new Date(Date.now() - (365 - i) * DAY_MS).toISOString().slice(0, 10),
      average,
      highest: average * 1.06,
      lowest: average * 0.94,
      order_count: 180 + Math.round(40 * Math.sin(i / 9)),
      volume: 2_400 + Math.round(900 * Math.sin(i / 7)),
    };
  });
}

function orders() {
  return Array.from({ length: 24 }, (_, i) => {
    const buy = i % 2 === 0;
    return {
      order_id: 7_000_000 + i,
      type_id: RIFTER,
      is_buy_order: buy,
      price: buy ? 440_000 - i * 3_000 : 470_000 + i * 3_000,
      volume_remain: 40 + i * 7,
      volume_total: 400,
      min_volume: 1,
      duration: 90,
      issued: new Date(Date.now() - i * HOUR_MS).toISOString(),
      location_id: 60003760,
      system_id: JITA,
      range: 'region',
    };
  });
}

function relatedKills(systemId: string) {
  if (systemId !== String(TAMA)) return {};
  const at = String(Date.now() - 2 * HOUR_MS - 5 * 60_000);
  return {
    [KILL_ID - 1]: {
      killID: KILL_ID - 1,
      dttm: { $date: { $numberLong: at } },
      npc: false,
      involved: [{ characterID: 95000002, corporationID: 98000102, isVictim: false }],
      victim: {
        shipTypeID: 621,
        characterID: 95000003,
        corporationID: 98000101,
        allianceID: 99000001,
        characterName: 'Oren Hale',
      },
      zkb: { hash: KILL_HASH, totalValue: 27_740_255 },
      locationName: 'Stargate (Kedama)',
    },
  };
}

function warfare() {
  const now = Date.now();
  return {
    updatedAt: now,
    changes: { 30002095: 8.8, 30003067: -1.8 },
    days: [2, 1, 0].map((ago) => ({
      date: new Date(now - ago * DAY_MS).toISOString().slice(0, 10),
      held: { 500002: 23 + ago, 500003: 47 - ago },
    })),
    insurgencies: {
      updatedAt: now,
      active: [
        {
          pirateFactionId: 500010,
          baseSystemId: TAMA,
          corruptionNeeded: 12,
          suppressionNeeded: 5,
          systems: [
            {
              id: TAMA,
              corruption: 4,
              corruptionPercent: 80,
              suppression: 1,
              suppressionPercent: 12,
            },
          ],
        },
      ],
    },
  };
}

const fwSystem = (
  solar_system_id: number,
  occupier_faction_id: number,
  victory_points: number
) => ({
  solar_system_id,
  occupier_faction_id,
  owner_faction_id: occupier_faction_id,
  contested: 'contested',
  victory_points,
  victory_points_threshold: 75_000,
});

export async function mockStreamPages(page: Page): Promise<void> {
  await page.route('https://data.neocomdesk.com/kills/**', (route) =>
    route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' } })
  );
  await page.route('https://zkillboard.com/api/related/**', (route) => {
    const systemId = new URL(route.request().url()).pathname.split('/')[3]!;
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify({
        summary: { teamA: { kills: relatedKills(systemId) }, teamB: { kills: [] } },
      }),
    });
  });
  await page.route('https://data.neocomdesk.com/faction-warfare/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(warfare()),
    })
  );
  await page.route('https://esi.evetech.net/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/\/$/, '');
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'X-Pages': '1' },
        body: JSON.stringify(body),
      });
    if (path === `/killmails/${KILL_ID}/${KILL_HASH}`) return json(killmail());
    if (path === '/universe/system_kills')
      return json([{ system_id: TAMA, ship_kills: 41, pod_kills: 17, npc_kills: 230 }]);
    if (path === '/fw/systems')
      return json([fwSystem(30002095, 500003, 51_750), fwSystem(30003067, 500002, 42_750)]);
    if (path === '/sovereignty/systems') return json({ solar_systems: [] });
    if (path === '/universe/system_jumps')
      return json([
        { system_id: JITA, ship_jumps: 2400 },
        { system_id: TAMA, ship_jumps: 610 },
      ]);
    if (/^\/markets\/\d+\/history$/.test(path)) return json(history());
    if (/^\/markets\/\d+\/orders$/.test(path)) return json(orders());
    if (path === '/universe/names') {
      const ids = route.request().postDataJSON() as number[];
      return json(
        ids
          .filter((id) => id in NAMES)
          .map((id) => ({ id, name: NAMES[id]![0], category: NAMES[id]![1] }))
      );
    }
    if (path === '/characters/95000001')
      return json({
        name: 'Vale Orin',
        birthday: '2018-05-04T00:00:00Z',
        gender: 'female',
        race_id: 1,
        bloodline_id: 1,
        corporation_id: 98000101,
        alliance_id: 99000001,
        security_status: 1.2,
      });
    if (path === '/characters/95000001/corporationhistory')
      return json([{ corporation_id: 98000101, record_id: 1, start_date: '2019-03-01T00:00:00Z' }]);
    if (/\/alliancehistory$/.test(path)) return json([]);
    if (path === '/alliances/99000001')
      return json({
        name: 'Stream Alliance',
        ticker: 'STRM',
        creator_corporation_id: 98000101,
        creator_id: 95000001,
        date_founded: '2019-03-01T00:00:00Z',
        executor_corporation_id: 98000101,
      });
    if (path === '/alliances/99000001/corporations') return json([98000101]);
    if (/^\/corporations\/\d+$/.test(path))
      return json({
        name: NAMES[Number(path.split('/')[2])]?.[0] ?? 'Corporation',
        ticker: 'DFU',
        member_count: 240,
        ceo_id: 95000001,
        creator_id: 95000001,
        tax_rate: 0.1,
        alliance_id: 99000001,
      });
    return route.fallback();
  });
}
