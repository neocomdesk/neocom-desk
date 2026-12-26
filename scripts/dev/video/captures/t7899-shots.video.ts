import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(120_000);
test.describe.configure({ mode: 'parallel' });
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7899-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 1500 },
  laptop: { width: 1024, height: 1500 },
  tablet: { width: 768, height: 1500 },
  mobile: { width: 390, height: 844 },
} as const;
const TAMA = 30002813;
const HULLS = [626, 22548, 608, 650, 621];
const VALUES = [48_200_000, 291_000_000, 3_100_000, 82_700_000, 31_500_000];
const ACTIVITY = Object.fromEntries(
  [1.2, 0.62, 0.58, 0.66, 0.7, 0.88, 1.1].map((weight, day) => [
    day,
    Array.from({ length: 24 }, (_, hour) =>
      Math.round(weight * 60 * Math.exp(-(((hour - 19) / 4.2) ** 2)) + ((day * 5 + hour) % 4))
    ),
  ])
);
const MONTHS = Object.fromEntries(
  [410, 388, 452, 501, 476, 430, 395, 520, 561, 498, 533, 340].map((shipsDestroyed, i) => [
    `2026${String(i + 1).padStart(2, '0')}`,
    { year: 2026, month: i + 1, shipsDestroyed },
  ])
);

type Row = [id: number, name: string, kills: number];
const list = (type: string, rows: Row[]) => ({
  type,
  values: rows.map(([id, name, kills]) => ({ id, name, kills })),
});
const FULL = [
  list('shipType', [
    [17722, 'Vigilant', 259],
    [29344, 'Exequror Navy Issue', 194],
    [11174, 'Keres', 144],
    [12013, 'Broadsword', 89],
    [212, 'Mjolnir Light Missile', 88],
    [17709, 'Omen Navy Issue', 88],
  ]),
  list('corporation', [
    [98000001, 'Halcyon Forge Industries', 264],
    [98000002, 'The Extraordinarily Long Corporation Name Society', 167],
    [98000003, 'Red Lantern Raiders', 142],
    [98000004, 'Quiet Harbour', 105],
    [98000005, 'Ashfall Company', 87],
  ]),
  list('alliance', [
    [99000001, 'Northern Lantern Collective', 424],
    [99000002, 'Gate Security Commission', 157],
    [99000003, 'Ember Pact', 65],
    [99000004, 'Low Tide', 41],
    [99000005, 'Second Dawn', 30],
  ]),
  list('location', [
    [50014002, 'Stargate (Nourvukaiken)', 639],
    [50013533, 'Stargate (Sujarento)', 37],
    [40178435, 'Tama III - Moon 1', 33],
    [50016380, 'Stargate (Kedama)', 30],
    [40178436, 'Tama IV', 25],
  ]),
];
const SPARSE = [
  list('shipType', [[17722, 'Vigilant', 2]]),
  list('corporation', [[98000003, 'Red Lantern Raiders', 2]]),
  list('location', [[50014002, 'Stargate (Nourvukaiken)', 1]]),
];

const stats = (topLists: unknown, week: number[] | null) => ({
  type: 'solarSystemID',
  activepvp: week
    ? Object.fromEntries(
        ['kills', 'characters', 'corporations', 'alliances', 'ships'].map((key, i) => [
          key,
          { count: week[i] },
        ])
      )
    : {},
  soloRatio: 38,
  avgGangSize: 4.2,
  activity: ACTIVITY,
  months: MONTHS,
  topLists,
});

const kills = (now: number) =>
  HULLS.map((ship_type_id, i) => ({
    killmail_id: 9_000_000 + i,
    killmail_time: new Date(now - (6 + i * 13) * 60_000).toISOString(),
    solar_system_id: TAMA,
    victim: { ship_type_id, damage_taken: 1, items: [] },
    attackers: [],
    zkb: { hash: `hash${i}`, totalValue: VALUES[i], npc: false },
  }));

async function open(page: Page, topLists: unknown, week: number[] | null) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, `./overview?info=place-${TAMA}&infoTab=pvp`, {
    warm: false,
    before: async (p) => {
      await p.route('https://zkillboard.com/api/**', async (route) => {
        const isStats = route.request().url().includes('/stats/');
        const now = await p.evaluate(() => Date.now());
        await route.fulfill({
          status: 200,
          headers: { 'access-control-allow-origin': '*' },
          contentType: 'application/json',
          body: JSON.stringify(isStats ? stats(topLists, week) : week ? kills(now) : []),
        });
      });
    },
  });
}

async function shoot(page: Page, file: string) {
  await page.getByRole('dialog').getByRole('tab').first().waitFor({ timeout: 60_000 });
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.waitForTimeout(900);
    const wide = await page
      .getByRole('dialog')
      .evaluate((dialog) =>
        [...dialog.querySelectorAll('*')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 40)
          .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`)
      );
    if (wide.length > 0) console.log('OVERFLOW', file, name, wide.join(' | '));
    await page.screenshot({ path: `${OUT}/${file}-${name}.png`, scale: 'css' });
    if (name !== 'mobile') continue;
    for (const [part, title] of [
      ['ships', 'Attacker ships'],
      ['locations', 'Kill locations'],
    ] as const) {
      const heading = page.getByRole('heading', { name: title });
      if ((await heading.count()) === 0) continue;
      await heading.evaluate((el) => {
        let box = el.parentElement;
        while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
        box?.scrollBy(0, el.getBoundingClientRect().top - box.getBoundingClientRect().top - 60);
      });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${OUT}/${file}-${name}-${part}.png`, scale: 'css' });
    }
  }
}

test('busy system', async ({ page }) => {
  await open(page, FULL, [976, 724, 340, 122, 254]);
  await shoot(page, 'busy');
});

test('quiet system with some lists missing', async ({ page }) => {
  await open(page, SPARSE, [2, 2, 1, 0, 1]);
  await shoot(page, 'sparse');
});

test('no kills this week', async ({ page }) => {
  await open(page, [], null);
  await shoot(page, 'empty');
});
