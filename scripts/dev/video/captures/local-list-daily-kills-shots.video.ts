import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/local-list-daily-kills-shots';
mkdirSync(OUT, { recursive: true });

const DAY = 86_400_000;
const today = Math.floor(Date.now() / DAY);
const iso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);

const FIRST = ['Ilsa', 'Bram', 'Kesh', 'Odra', 'Tovin', 'Mirel', 'Sanne', 'Juro', 'Pell'];
const LAST = ['Morrow', 'Vance', 'Tarn', 'Okoro', 'Lind'];
const PILOTS = LAST.flatMap((last) => FIRST.map((first) => `${first} ${last}`)).map((name, i) => ({
  id: 95000100 + i,
  name,
}));

const SYSTEMS = [30000142, 30002537, 30004759];
const HULLS = [22456, 24702, 11999, 11202, 587];
const LABELS = ['loc:highsec', 'loc:lowsec', 'loc:nullsec'];

const killsFor = (id: number) => {
  const n = id % 9;
  return Array.from({ length: n * 2 }, (_, i) => ({
    back: 1 + ((i * 5 + id) % 60),
    place: (id + (i % 4 === 0 ? 1 : 0)) % 3,
    hull: HULLS[(id + (i % 3 === 0 ? 1 : 0)) % HULLS.length],
  }));
};

const summary = {
  through: iso(today - 1),
  entries: Object.fromEntries(
    PILOTS.map(({ id }) => [
      id,
      [
        killsFor(id).flatMap(({ back, place, hull }) => [today - back, SYSTEMS[place], hull, 1, 1]),
        [],
      ],
    ])
  ),
};

const zkillKills = (id: number) =>
  killsFor(id).map(({ back, place, hull }, i) => ({
    killmail_id: id * 100 + i,
    killmail_time: new Date(Date.now() - back * DAY).toISOString(),
    solar_system_id: SYSTEMS[place],
    victim: { ship_type_id: 587, character_id: 95000002, corporation_id: 98000002 },
    attackers: [{ character_id: id, corporation_id: 98000001, ship_type_id: hull }],
    zkb: { hash: `h${i}`, totalValue: 21_000_000, npc: false, labels: [LABELS[place]] },
  }));

const install =
  ({ zkill, daily }: { zkill: boolean; daily: boolean }) =>
  async (page: Page) => {
    await page.route(/\/universe\/ids\/?(\?|$)/, (route) =>
      route.fulfill({ json: { characters: PILOTS } })
    );
    await page.route('https://zkillboard.com/api/**', (route) => {
      if (!zkill) return;
      const url = route.request().url();
      if (/\/stats\//.test(url)) {
        return route.fulfill({
          json: { shipsDestroyed: 80, shipsLost: 20, dangerRatio: 82, gangRatio: 76 },
        });
      }
      const id = Number(/characterID\/(\d+)/.exec(url)?.[1]);
      return route.fulfill({ json: /losses/.test(url) ? [] : zkillKills(id) });
    });
    await page.route('**/kills/index/**', (route) =>
      daily ? route.fulfill({ json: summary }) : route.fulfill({ status: 503 })
    );
  };

const STATES = {
  'before-loading': { zkill: false, daily: false },
  'after-loading': { zkill: false, daily: true },
  'before-settled': { zkill: true, daily: false },
  'after-settled': { zkill: true, daily: true },
} as const;

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 1100 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  for (const [state, sources] of Object.entries(STATES)) {
    test(`${state}, ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await hideSandboxNoise(page);
      await openWorld(page, './travel/pilot', { warm: false, before: install(sources) });
      const box = page.getByPlaceholder('Pilot name, Local, or D-Scan');
      await box.waitFor({ timeout: 40_000 });
      await box.fill(PILOTS.map((pilot) => pilot.name).join('\n'));
      await page.getByRole('main').getByRole('button', { name: 'Look up', exact: true }).click();
      await page.getByRole('heading', { level: 3 }).first().waitFor({ timeout: 20_000 });
      await page.waitForTimeout(sources.zkill ? 9000 : 4000);
      await page.screenshot({ path: `${OUT}/${state}-${label}.png`, scale: 'css', fullPage: true });
    });
  }
}
