import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(120_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7753-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  laptop: { width: 1024, height: 768 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
} as const;
const RENS = 30002510;
const HULLS = [626, 22548, 608, 650, 621];
const VALUES = [48_200_000, 291_000_000, 3_100_000, 82_700_000, 31_500_000];
const ACTIVITY = Object.fromEntries(
  [1.2, 0.62, 0.58, 0.66, 0.7, 0.88, 1.1].map((weight, day) => [
    day,
    Object.fromEntries(
      Array.from({ length: 24 }, (_, hour) => [
        hour,
        Math.round(weight * 60 * Math.exp(-(((hour - 19) / 4.2) ** 2)) + ((day * 5 + hour) % 4)),
      ]).filter(([, count]) => count !== 0)
    ),
  ])
);
const MONTHS = Object.fromEntries(
  [410, 388, 452, 501, 476, 430, 395, 520, 561, 498, 533, 340].map((shipsDestroyed, i) => [
    `2026${String(i + 1).padStart(2, '0')}`,
    { year: 2026, month: i + 1, shipsDestroyed },
  ])
);
const STATS = {
  type: 'solarSystemID',
  activepvp: {
    kills: { count: 512 },
    characters: { count: 341 },
    corporations: { count: 118 },
    alliances: { count: 46 },
    ships: { count: 64 },
  },
  soloRatio: 38,
  avgGangSize: 4.2,
  activity: ACTIVITY,
  months: MONTHS,
};

const kills = (now: number) =>
  HULLS.map((ship_type_id, i) => ({
    killmail_id: 9_000_000 + i,
    killmail_time: new Date(now - (6 + i * 13) * 60_000).toISOString(),
    solar_system_id: 30002510,
    victim: { ship_type_id, damage_taken: 1, items: [] },
    attackers: [],
    zkb: { hash: `hash${i}`, totalValue: VALUES[i], npc: false },
  }));

async function open(page: Page, tab: string | null, zkillUp = true, systemId = RENS) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  const address = `./overview?info=place-${systemId}${tab ? `&infoTab=${tab}` : ''}`;
  await openWorld(page, address, {
    warm: false,
    before: async (p) => {
      await p.route('https://zkillboard.com/api/**', async (route) => {
        const headers = { 'access-control-allow-origin': '*' };
        if (!zkillUp) return route.fulfill({ status: 429, headers, body: '{}' });
        const isStats = route.request().url().includes('/stats/');
        const now = await p.evaluate(() => Date.now());
        await route.fulfill({
          status: 200,
          headers,
          contentType: 'application/json',
          body: JSON.stringify(isStats ? STATS : kills(now)),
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
  }
}

for (const tab of ['overview', 'pvp', 'stations', 'planets']) {
  test(tab, async ({ page }) => {
    await open(page, tab === 'overview' ? null : tab);
    await shoot(page, tab);
  });
}

test('pvp with zKillboard down', async ({ page }) => {
  await open(page, 'pvp', false);
  await shoot(page, 'pvp-down');
});

test('planet counts fallback', async ({ page }) => {
  await page.route('**/data/planets.json*', (route) =>
    route.fulfill({ status: 500, contentType: 'text/plain', body: 'down' })
  );
  await open(page, 'planets');
  await shoot(page, 'planet-counts');
});

test('the system with the most planets', async ({ page }) => {
  await open(page, 'planets', true, 30002741);
  await shoot(page, 'planets-most');
});

test('the title bar menu', async ({ page }) => {
  await open(page, null);
  await page.getByRole('dialog').getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Show on map' }).waitFor();
  await page.screenshot({ path: `${OUT}/menu-desktop.png`, scale: 'css' });
});

test.describe('German', () => {
  test.use({ locale: 'de-DE' });
  for (const tab of ['pvp', 'stations']) {
    test(`${tab} in German`, async ({ page }) => {
      await open(page, tab);
      await shoot(page, `${tab}-de`);
    });
  }
});
