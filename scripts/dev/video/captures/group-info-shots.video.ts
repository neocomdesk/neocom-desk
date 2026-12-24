import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { utcDay } from '../../../../src/engine/localDay';
import { DAY_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { ALLIANCE, CORPORATION } from '../world/cast';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/group-info-shots';
mkdirSync(OUT, { recursive: true });

const day = (back: number) => utcDay(Date.now() - back * DAY_MS);

const report = {
  kills: [1412, 1130],
  losses: [186, 214],
  ships: [
    [12005, 640, 88, [900, 61, 88]],
    [22456, 505, 41, [901, 12, 41]],
    [11969, 377, 19, [902, 14, 19]],
    [24702, 210, 33, null],
    [11999, 122, 9, [903, 5, 9]],
    [11202, 98, 12, null],
    [587, 40, 22, null],
    [11963, 31, 0, null],
  ],
  systems: [
    [30002537, 412],
    [30004759, 188],
    [30000142, 71],
    [30002187, 44],
    [30045349, 12],
  ],
  hours: Array.from({ length: 168 }, (_, i) => {
    const hour = i % 24;
    return hour >= 17 && hour <= 23 ? 6 + ((i * 7) % 13) : hour < 3 ? 3 : 0;
  }),
};

const THEIRS = 92000001;
const today = Math.floor(Date.now() / DAY_MS);
const theirs = { ...report, victims: [CORPORATION.id, 4, today - 46] };
const ours = {
  kills: [140, 96],
  losses: [31, 44],
  ships: [],
  systems: [],
  hours: Array.from({ length: 168 }, (_, i) => {
    const hour = i % 24;
    return hour >= 20 || hour <= 4 ? 2 + ((i * 5) % 7) : 0;
  }),
  victims: [THEIRS, 12, today - 21],
};

const THEIR_CORPORATION = {
  name: 'Sebiestor Salvage',
  ticker: 'SS',
  member_count: 412,
  tax_rate: 0.1,
  tax_rates: { isk: 10 },
  ceo_id: 2112000101,
  creator_id: 2112000101,
  date_founded: '2014-03-11T00:00:00Z',
  home_station_id: 60003760,
  shares: 1000,
  war_eligible: true,
  url: 'https://example.com',
  description:
    'We hunt in Metropolis and salvage what is left. New pilots welcome: we teach tackle, scouting and small gang fights, and we replace the ships you lose on our fleets.',
};

const STATES = [
  ['corporation', 'corporation', THEIRS, true],
  ['own', 'corporation', CORPORATION.id, true],
  ['russian', 'corporation', THEIRS, true],
  ['german', 'corporation', THEIRS, true],
  ['alliance', 'alliance', ALLIANCE.id, true],
  ['quiet', 'corporation', THEIRS, false],
] as const;

const VIEWPORTS = [
  ['desktop', { width: 1440, height: 1000 }],
  ['mobile', { width: 390, height: 844 }],
] as const;

for (const [label, viewport] of VIEWPORTS) {
  for (const [state, kind, id, reported] of STATES) {
    test(`${state}, ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await hideSandboxNoise(page);
      const language = { russian: 'ru', german: 'de' }[state as string] ?? 'en';
      await page.addInitScript((code) => localStorage.setItem('neocom.language', code), language);
      await openWorld(page, `./travel/pilot?info=${kind}-${id}`, {
        warm: false,
        before: async (p) => {
          await p.route(new RegExp(`/corporations/${THEIRS}/?(\\?|$)`), (route) =>
            route.fulfill({ json: THEIR_CORPORATION })
          );
          await p.route('https://zkillboard.com/api/**', (route) =>
            route.fulfill({
              json: {
                shipsDestroyed: 48_120,
                shipsLost: 9_640,
                iskDestroyed: 9_100_000_000_000,
                iskLost: 2_400_000_000_000,
                dangerRatio: 78,
                gangRatio: 91,
                info: { memberCount: 4120 },
                topAllTime: [
                  {
                    type: 'ship',
                    data: [
                      { shipTypeID: 587, kills: 3010 },
                      { shipTypeID: 22456, kills: 1880 },
                      { shipTypeID: 12005, kills: 1410 },
                      { shipTypeID: 11969, kills: 902 },
                    ],
                  },
                ],
              },
            })
          );
          await p.route('**/kills/index/**', (route) =>
            reported
              ? route.fulfill({
                  json: {
                    from: day(90),
                    through: day(1),
                    missing: [],
                    entries: { [id]: theirs, [CORPORATION.id]: ours },
                  },
                })
              : route.fulfill({ status: 404 })
          );
        },
      });
      const dialog = page.getByRole('dialog');
      await dialog.waitFor({ timeout: 60_000 });
      await page.waitForTimeout(3000);
      const wide = await dialog.evaluate((node) =>
        [...node.querySelectorAll('*')]
          .filter(
            (el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'auto'
          )
          .map((el) => `${el.className} ${el.scrollWidth}>${el.clientWidth}`)
      );
      if (wide.length > 0) console.log(`sideways scroll: ${state} ${label}`, wide);
      await page.screenshot({ path: `${OUT}/${state}-${label}-first-screen.png`, scale: 'css' });
      await page.setViewportSize({
        width: viewport.width,
        height: label === 'mobile' ? 2400 : 2000,
      });
      await page.waitForTimeout(500);
      await dialog.screenshot({ path: `${OUT}/${state}-${label}.png`, scale: 'css' });
      if (!reported) return;
      for (const fold of await dialog
        .locator('button[aria-expanded=false]')
        .all()
        .then((all) => all.reverse()))
        await fold.click();
      await page.waitForTimeout(1000);
      await dialog.screenshot({ path: `${OUT}/${state}-${label}-open.png`, scale: 'css' });
    });
  }
}
