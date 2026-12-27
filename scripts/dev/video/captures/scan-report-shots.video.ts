import { test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { pasteText } from '../kit/paste';
import { DAY_MS, HOUR_MS } from '../../../../src/lib/age';
import { emulatorPorts } from '../world/firebase';
import { installEmulatorPorts, installMint } from '../world/firebaseRoutes';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/scan-report-shots';
mkdirSync(OUT, { recursive: true });

const AMAMAKE = 30002537;
const ASTERO = 33468;
const LOADED_AT = Date.now();

const HULL = {
  sabre: 22456,
  loki: 29990,
  muninn: 12015,
  hurricane: 24702,
  stiletto: 11198,
  rifter: 587,
  venture: 32880,
};

interface Sample {
  id: number;
  name: string;
  corp: number;
  kills: number;
  hoursAgo: number;
  hulls: number[];
}

const sample = (
  id: number,
  name: string,
  corp: number,
  kills: number,
  hoursAgo: number,
  hulls: number[]
): Sample => ({ id, name, corp, kills, hoursAgo, hulls });

const RED = 98100001;
const COLDWATER = 98100002;
const CORPS: Record<number, string> = {
  [RED]: 'Red Tally',
  [COLDWATER]: 'Coldwater Haulage',
  98100003: 'Ninth Meridian',
  98100004: 'Sable Drift',
};

const vex = sample(95100001, 'Vex Harrowgate', RED, 64, 1, [HULL.sabre, HULL.loki]);
const mira = sample(95100002, 'Mira Solenne', RED, 41, 3, [HULL.loki, HULL.muninn]);
const joran = sample(95100003, 'Joran Pell', RED, 12, 40, [HULL.muninn]);
const tamsin = sample(95100004, 'Tamsin Orre', COLDWATER, 2, 500, [HULL.rifter]);
const ibo = sample(95100005, 'Ibo Kestrane', COLDWATER, 0, 0, []);
const dask = sample(95100006, 'Dask Moreno', RED, 88, 1, [HULL.stiletto, HULL.sabre]);
const ruva = sample(95100007, 'Ruva Kint', COLDWATER, 1, 300, [HULL.venture]);

const FIRST = ['Ilsa', 'Bram', 'Kesh', 'Odra', 'Tovin', 'Sanne', 'Juro'];
const LAST = ['Morrow', 'Vance', 'Tarn', 'Okoro', 'Lind'];
const crowd = LAST.flatMap((last, l) =>
  FIRST.map((first, f) => {
    const i = l * FIRST.length + f;
    const hunter = i < 4;
    return sample(
      95200001 + i,
      `${first} ${last}`,
      hunter ? RED : RED + (i % 4),
      hunter ? 30 - i * 5 : i % 3 === 0 ? 1 : 0,
      hunter ? 5 + i * 9 : 400 + i,
      hunter ? [HULL.hurricane, HULL.muninn] : [HULL.rifter]
    );
  })
);
const PILOTS = [vex, mira, joran, tamsin, ibo, dask, ruva, ...crowd];

const killsOf = (pilot: Sample) =>
  Array.from({ length: pilot.kills }, (_, i) => ({
    killmail_id: pilot.id * 1000 + pilot.kills - i,
    killmail_time: new Date(
      LOADED_AT - pilot.hoursAgo * HOUR_MS - (i * 20 * DAY_MS) / pilot.kills
    ).toISOString(),
    solar_system_id: AMAMAKE,
    victim: {
      ship_type_id: HULL.venture,
      character_id: 95000002,
      corporation_id: 98000002,
      damage_taken: 2400,
      items: [],
    },
    attackers: [
      {
        character_id: pilot.id,
        corporation_id: pilot.corp,
        ship_type_id: pilot.hulls[i % pilot.hulls.length],
        damage_done: 2400,
        final_blow: true,
        security_status: -5,
      },
    ],
    zkb: { hash: `h${i}`, totalValue: 21_000_000, npc: false, labels: ['loc:lowsec'] },
  }));

const killById = (id: number) => {
  const pilot = PILOTS.find((p) => p.id === Math.floor(id / 1000));
  return pilot && killsOf(pilot).find((kill) => kill.killmail_id === id);
};

let fleetRole: 'boss' | 'member' | null = null;

async function install(page: Page) {
  await page.route(/\/characters\/\d+\/fleet\/?(\?|$)/, (route) => {
    const own = Number(/characters\/(\d+)/.exec(route.request().url())?.[1]);
    return fleetRole === null
      ? route.fulfill({ status: 404, json: { error: 'Character is not in a fleet' } })
      : route.fulfill({
          json: {
            fleet_id: 1,
            fleet_boss_id: fleetRole === 'boss' ? own : mira.id,
            role: 'squad_member',
            wing_id: 1,
            squad_id: 1,
          },
        });
  });
  await page.route(/\/fleets\/1\/members/, (route) =>
    route.fulfill({
      json: [mira, ibo].map(({ id }) => ({
        character_id: id,
        ship_type_id: HULL.loki,
        solar_system_id: AMAMAKE,
        join_time: new Date(LOADED_AT).toISOString(),
        role: 'squad_member',
        takes_fleet_warp: true,
        wing_id: 1,
        squad_id: 1,
      })),
    })
  );
  await page.route(/\/universe\/ids\/?(\?|$)/, (route) =>
    route.fulfill({ json: { characters: PILOTS.map(({ id, name }) => ({ id, name })) } })
  );
  await page.route(/\/characters\/affiliation/, (route) =>
    route.fulfill({
      json: (route.request().postDataJSON() as number[]).map((id) => ({
        character_id: id,
        corporation_id: PILOTS.find((p) => p.id === id)?.corp ?? 98000001,
      })),
    })
  );
  await page.route(/\/universe\/names/, (route) => {
    const ids = route.request().postDataJSON() as number[];
    if (!ids.every((id) => CORPS[id] ?? PILOTS.some((p) => p.id === id))) return route.fallback();
    return route.fulfill({
      json: ids.map((id) => ({
        id,
        name: CORPS[id] ?? PILOTS.find((p) => p.id === id)?.name,
        category: CORPS[id] ? 'corporation' : 'character',
      })),
    });
  });
  await page.route(/\/characters\/\d+\/ship\/?(\?|$)/, (route) =>
    route.fulfill({ json: { ship_item_id: 1, ship_name: 'Quiet Work', ship_type_id: ASTERO } })
  );
  await page.route('https://zkillboard.com/api/**', (route) => {
    const url = route.request().url();
    if (/\/stats\//.test(url)) {
      return route.fulfill({
        json: { shipsDestroyed: 80, shipsLost: 20, dangerRatio: 82, gangRatio: 76 },
      });
    }
    const one = /killID\/(\d+)/.exec(url);
    if (one) return route.fulfill({ json: [killById(Number(one[1]))] });
    const pilot = PILOTS.find((p) => p.id === Number(/characterID\/(\d+)/.exec(url)?.[1]));
    return route.fulfill({ json: /losses/.test(url) || !pilot ? [] : killsOf(pilot) });
  });
  await page.route(/\/killmails\/(\d+)\//, (route) =>
    route.fulfill({
      json: killById(Number(/killmails\/(\d+)/.exec(route.request().url())?.[1])),
    })
  );
  await page.route('**/kills/index/**', (route) => route.fulfill({ status: 503 }));
}

type Row = [typeId: number, name: string, type: string, distance: string];
const text = (rows: Row[]) => rows.map((row) => row.join('\t')).join('\n');
const local = (pilots: Sample[]) => pilots.map((pilot) => pilot.name).join('\n');

const PLANET: Row = [2016, 'Amamake III', 'Planet (Barren)', '1.4 AU'];
const ASTRAHUS: Row = [35832, 'Amamake - Quiet Harbour', 'Astrahus', '-'];
const NEAR: Row[] = [
  [HULL.sabre, 'Last Word', 'Sabre', '18 km'],
  [HULL.loki, 'Undertow', 'Loki', '42 km'],
  [HULL.loki, 'Low Tide', 'Loki', '57 km'],
];
const FAR: Row[] = [
  [37604, 'Lantern', 'Apostle', '-'],
  [HULL.muninn, 'Raven One', 'Muninn', '-'],
  [HULL.muninn, 'Raven Two', 'Muninn', '-'],
  [11987, 'Stitch', 'Guardian', '-'],
  [11987, 'Suture', 'Guardian', '-'],
];
const STILETTO: Row = [HULL.stiletto, 'Needle', 'Stiletto', '-'];
const THIRD_MUNINN: Row = [HULL.muninn, 'Raven Three', 'Muninn', '-'];
const SHIPS = [...NEAR, STILETTO, ...FAR, THIRD_MUNINN];
const GANG = text([...SHIPS, PLANET, ASTRAHUS]);
const DRONES = Array.from({ length: 5 }, (): Row => [2488, 'Warrior II', 'Warrior II', '17 km']);
const BARE = text([...SHIPS, ...DRONES]);
const RESCAN = text([
  [HULL.stiletto, 'Needle', 'Stiletto', '12 km'],
  ...NEAR,
  [HULL.hurricane, 'Broadside', 'Hurricane', '-'],
  ...FAR,
  PLANET,
  ASTRAHUS,
]);
const QUIET_ROWS: Row[] = [
  [HULL.venture, 'Pebble', 'Venture', '31 km'],
  [17478, 'Dig', 'Retriever', '-'],
  [648, 'Milk Run', 'Badger', '-'],
  PLANET,
  ASTRAHUS,
];
const QUIET = text(QUIET_ROWS);

const FIVE = local([vex, mira, joran, tamsin, ibo]);
const SIX = local([dask, vex, mira, joran, ruva, ibo]);
const FORTY = local([vex, mira, joran, ...crowd.slice(0, 4), tamsin, ibo, ...crowd.slice(4)]);

const STATES: Record<string, string[]> = {
  both: [GANG, FIVE],
  'dscan-only': [GANG],
  'local-only': [FIVE],
  'no-celestials': [BARE],
  rescan: [GANG, FIVE, RESCAN],
  relocal: [GANG, FIVE, 'later', SIX],
  crowd: [GANG, FORTY],
  quiet: [QUIET, local([ruva, tamsin, ibo]), QUIET],
  'fleet-boss': [GANG, FIVE],
  'fleet-member': [GANG, FIVE],
};

const problems: string[] = [];
const watch = (page: Page, where: string) =>
  page.on('pageerror', (error) => problems.push(`${where}: ${error.message}`));

async function paste(page: Page, steps: string[]) {
  await page.getByRole('main').getByRole('combobox').first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  for (const step of steps) {
    if (step === 'later') {
      await page.evaluate(() => {
        const real = Date.now.bind(Date);
        Date.now = () => real() + 180_000;
      });
      continue;
    }
    await pasteText(page, step);
    await page.waitForTimeout(3500);
  }
  await page.mouse.move(2, 2);
  await page.waitForTimeout(steps.includes(FORTY) ? 8000 : 2500);
}

const open = async (page: Page, where: string) => {
  watch(page, where);
  await hideSandboxNoise(page);
  await openWorld(page, './travel/pilot', {
    warm: false,
    before: install,
    systemId: AMAMAKE,
    stationId: null,
  });
};

const WIDTHS = [
  ['1440', { width: 1440, height: 1100 }],
  ['390', { width: 390, height: 844 }],
] as const;

for (const [width, viewport] of WIDTHS) {
  for (const [state, steps] of Object.entries(STATES)) {
    test(`${state} ${width}`, async ({ page }) => {
      fleetRole = state === 'fleet-boss' ? 'boss' : state === 'fleet-member' ? 'member' : null;
      await page.setViewportSize(viewport);
      await open(page, `${state}-${width}`);
      await paste(page, steps);
      const facts = await page.evaluate(() => ({
        comms: document.querySelector('[data-testid="comms-line"]')?.textContent,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
        text: document.querySelector('main')?.innerText,
      }));
      writeFileSync(
        `${OUT}/${state}-${width}.json`,
        JSON.stringify({ ...facts, problems }, null, 2)
      );
      await page.screenshot({
        path: `${OUT}/${state}-${width}.png`,
        scale: 'css',
        fullPage: true,
      });
    });
  }
}

for (const [width, viewport] of WIDTHS) {
  test(`details ${width}`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize(viewport);
    await open(page, `details-${width}`);
    await paste(page, [GANG, FORTY]);
    const main = page.getByRole('main');
    const shoot = (name: string, fullPage = true) =>
      page.screenshot({ path: `${OUT}/${name}-${width}.png`, scale: 'css', fullPage });
    const line = () => page.getByTestId('comms-line').innerText();
    const copied = () => page.evaluate(() => navigator.clipboard.readText());
    const log: Record<string, unknown> = {};

    await main.getByRole('button', { name: 'Copy for comms' }).click();
    log.copied = await copied();
    log.copiedIsShown = log.copied === (await line());

    await main.getByRole('button', { name: /^Everything on D-Scan/ }).click();
    await main.getByRole('button', { name: /more pilots, rated/ }).click();
    await page.waitForTimeout(1500);
    await shoot('expanded');

    const link = main.getByRole('button', { name: /killmail/i }).first();
    log.killmail = await link.getAttribute('aria-label');
    await link.click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(3000);
    log.killmailDialog = (await page.getByRole('dialog').innerText()).slice(0, 400);
    await shoot('killmail', false);
    await page.keyboard.press('Escape');

    await main.getByRole('button', { name: 'Paste fleet to hide it' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await dialog.getByRole('textbox').fill(
      [
        [mira.name, 'Amamake', 'Loki', 'Strategic Cruiser', 'Squad Member', '5 - 5 - 5', ''],
        [ibo.name, 'Amamake', 'Guardian', 'Logistics', 'Squad Member', '5 - 5 - 5', ''],
      ]
        .map((row) => row.join('\t'))
        .join('\n')
    );
    await page.waitForTimeout(500);
    await shoot('fleet-dialog', false);
    await dialog.getByRole('button').last().click();
    await page.waitForTimeout(2000);
    log.afterFleet = await line();
    log.header = await main.locator('header').last().innerText();
    await shoot('fleet-hidden');
    writeFileSync(`${OUT}/details-${width}.json`, JSON.stringify({ ...log, problems }, null, 2));
  });
}

test('share link round trip', async ({ page, context, browser }) => {
  test.skip(process.env.VITE_FIREBASE_EMULATORS !== '1', 'needs the Firestore emulator');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize(WIDTHS[0][1]);
  watch(page, 'share');
  await hideSandboxNoise(page);
  await openWorld(page, './travel/pilot', {
    warm: false,
    systemId: AMAMAKE,
    stationId: null,
    before: async (p) => {
      await install(p);
      await installEmulatorPorts(p, emulatorPorts(process.env));
      await installMint(p, {});
    },
  });
  await paste(page, [GANG, FIVE]);
  await page.getByRole('main').getByRole('button', { name: 'Share link' }).click();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${OUT}/share-sent.png`, scale: 'css' });
  const url = await page.evaluate(() => navigator.clipboard.readText());
  for (const [width, viewport] of WIDTHS) {
    const fresh = await browser.newContext({ viewport, colorScheme: 'dark' });
    const visitor = await fresh.newPage();
    watch(visitor, `shared-${width}`);
    await install(visitor);
    await installEmulatorPorts(visitor, emulatorPorts(process.env));
    await visitor.goto(url);
    await visitor.waitForTimeout(9000);
    const seen = await visitor.evaluate(() => document.body.innerText);
    writeFileSync(
      `${OUT}/shared-${width}.json`,
      JSON.stringify({ url, seen, yours: seen.match(/.*\byour?\b.*/gi), problems }, null, 2)
    );
    await visitor.screenshot({
      path: `${OUT}/shared-${width}.png`,
      scale: 'css',
      fullPage: true,
    });
    await fresh.close();
  }
});
