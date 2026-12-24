import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/pilot-ships-used-shots';
mkdirSync(OUT, { recursive: true });

const PILOT = 95000009;
const DAY = 86_400_000;
const day = (back: number) => new Date(Date.now() - back * DAY).toISOString().slice(0, 10);
const minute = (back: number, hour: number) =>
  Math.floor((Date.parse(`${day(back)}T00:00:00Z`) + hour * 3_600_000) / 60_000);

const SABRE = [11, 2605, 12, 1447, 13, 1447, 19, 5973, 20, 4027, 21, 3841, 27, 2873, 28, 2873];
const SABRE_OTHER = [11, 2048, 12, 519, 13, 519, 19, 440, 20, 3244, 21, 447, 27, 2889, 28, 2889];
const HURRICANE = [11, 2048, 12, 519, 13, 1541, 19, 12076, 20, 3841, 27, 2889, 28, 2889];

const loss = (
  id: number,
  back: number,
  hour: number,
  ship: number,
  fit: number[],
  pilot = PILOT
) => [id, minute(back, hour), 30000142, ship, 6, fit, pilot, 98000001, 0];
const kill = (id: number, back: number, hour: number, ship: number) => [
  id,
  minute(back, hour),
  30000142,
  587,
  98000002,
  0,
  6,
  [ship, 1],
];
const HULLS = [22456, 22456, 22456, 24702, 24702, 11999, 11202];
const KILLS = Array.from({ length: 90 }, (_, i) =>
  kill(1000 + i, 1 + ((i * 7) % 170), 17 + ((i * 5) % 6), HULLS[i % HULLS.length])
);
const LOSSES = [
  loss(904, 9, 19, 22456, SABRE),
  loss(903, 31, 20, 22456, SABRE),
  loss(902, 55, 18, 22456, SABRE_OTHER),
  loss(901, 70, 21, 24702, HURRICANE),
  loss(900, 9, 19, 670, []),
];
const VAGABOND = [11, 2048, 12, 519, 19, 12076, 20, 3841, 27, 2873];
const FOUGHT = KILLS.find((row) => (row[7] as number[])[0] === 11999)!;
const MATES = [801, 802].map((id) => [
  id,
  FOUGHT[1],
  30000142,
  11999,
  6,
  VAGABOND,
  id,
  98000001,
  0,
]);

const shard = (id: string, entry: object, missing: string[]) => ({
  from: day(180),
  through: day(1),
  missing,
  entries: { [id]: entry },
});

const zkillKill = (id: number, back: number) => ({
  killmail_id: id,
  killmail_time: new Date(Date.now() - back * DAY).toISOString(),
  solar_system_id: 30000142,
  victim: { ship_type_id: 587, character_id: 95000002, corporation_id: 98000002 },
  attackers: [
    { character_id: PILOT, corporation_id: 98000001, ship_type_id: 22456, final_blow: true },
  ],
  zkb: { hash: `h${id}`, totalValue: 21_000_000, npc: false, labels: ['loc:lowsec'] },
});

type State = 'full' | 'gap' | 'unreachable';

const install = (state: State) => async (page: Page) => {
  await page.route('https://zkillboard.com/api/**', (route) => {
    const url = route.request().url();
    if (/\/stats\//.test(url))
      return route.fulfill({
        json: {
          shipsDestroyed: 812,
          shipsLost: 64,
          iskDestroyed: 91_000_000_000,
          iskLost: 7_400_000_000,
          soloKills: 38,
          dangerRatio: 82,
          gangRatio: 76,
          topAllTime: [
            {
              type: 'ship',
              data: [
                { shipTypeID: 587, kills: 301 },
                { shipTypeID: 22456, kills: 188 },
              ],
            },
          ],
        },
      });
    if (/losses/.test(url)) return route.fulfill({ json: [] });
    return route.fulfill({
      json: Array.from({ length: 24 }, (_, i) => zkillKill(2000 - i, 2 + i * 3)),
    });
  });
  await page.route('**/kills/index/**', (route) => {
    if (state === 'unreachable') return route.fulfill({ status: 503 });
    const url = route.request().url();
    const missing = state === 'gap' ? [day(40), day(41)] : [];
    return route.fulfill({
      json: /corporations/.test(url)
        ? shard(String(corporationId), { kills: [], losses: MATES }, [])
        : shard(String(PILOT), { kills: KILLS, losses: LOSSES }, missing),
    });
  });
};
let corporationId = 98000001;

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 1500 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  for (const state of ['full', 'gap', 'unreachable'] as const) {
    test(`${state}, ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await hideSandboxNoise(page);
      page.on('response', async (response) => {
        if (!new RegExp(`/characters/${PILOT}/?(\\?|$)`).test(response.url())) return;
        const body = await response.json().catch(() => null);
        if (body?.corporation_id) corporationId = body.corporation_id;
      });
      await openWorld(page, `./travel/pilot?pilot=${PILOT}`, {
        warm: false,
        before: install(state),
      });
      const ships = page.getByRole('region', { name: /Ships used|Flies on kills/ });
      await ships.waitFor({ timeout: 90_000 });
      await page.waitForTimeout(3000);
      await ships.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${OUT}/${state}-${label}.png`, scale: 'css', fullPage: true });
    });
  }
}
