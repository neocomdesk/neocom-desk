import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? '.cache/t8073-shots';
mkdirSync(OUT, { recursive: true });

const ALLIANCE_ID = 99000001;
const OTHERS = 99000050;
const HOME = 30004759;
const AWAY = 30003966;
const FAR_A = 30004706;
const FAR_B = 30004751;
const UNLISTED = 30004712;
const BEYOND = 30004743;
const ARCHON = 23757;

const claim = (systemId: number, allianceId: number) => ({
  solar_system_id: systemId,
  claim: { alliance: { alliance_id: allianceId } },
});

const SOV = {
  solar_systems: [
    claim(HOME, ALLIANCE_ID),
    claim(AWAY, OTHERS),
    claim(FAR_A, OTHERS),
    claim(FAR_B, OTHERS),
    claim(BEYOND, OTHERS),
  ],
};

const gate = (fromId: number, toId: number, name: string) => ({
  id: `paste:${fromId}:${toId}`,
  fromId,
  toId,
  name,
  source: 'paste',
  foundBy: [],
  savedAt: 1,
});

const route = (from: number, to: number) =>
  `./travel/route?from=${from}&stops=${to}&pin=ansiblex&jb=1`;

async function show(page: Page, url: string, name: string) {
  for (const [width, height] of [
    [1440, 900],
    [390, 1500],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 30_000 });
    await page
      .getByText(/Ways to fly|this leg flies/)
      .first()
      .waitFor({ timeout: 30_000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${name}-${width}.png`, scale: 'css', fullPage: true });
  }
}

test('t8073 ansiblex access', async ({ page }) => {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './travel/route', {
    systemId: HOME,
    warm: false,
    settings: [{ key: 'routeBridges', value: true }],
    before: async (p) => {
      await p.route(
        (url) => url.pathname.endsWith('/sovereignty/systems'),
        (r) => r.fulfill({ json: SOV })
      );
    },
  });
  await putRows(page, 'ansiblexGates', [
    gate(HOME, AWAY, '1DQ1-A » T8T-RA - Highway'),
    gate(FAR_A, FAR_B, 'UHKL-N » K-6K16 - Back road'),
    gate(UNLISTED, BEYOND, 'NOL-M9 » MJXW-P - Spur'),
  ]);
  await show(page, route(HOME, AWAY), '1-open');
  await show(page, route(AWAY, HOME), '2-closed');
  await show(page, route(UNLISTED, BEYOND), '3-unchecked');

  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto(route(HOME, AWAY), { waitUntil: 'domcontentloaded' });
    await page
      .getByRole('heading', { name: /Ways to fly/ })
      .first()
      .waitFor({ timeout: 30_000 });
    if (width === 390) {
      const rules = page.getByRole('button', { name: 'Show route rules' });
      await rules.click({ timeout: 5000 }).catch(() => undefined);
    }
    const more = page.getByRole('button', { name: /More route options/ }).first();
    await more.click({ timeout: 5000 }).catch(() => undefined);
    await page.getByRole('button', { name: /Ansiblex known/ }).click({ timeout: 10_000 });
    await page.getByRole('dialog').getByText('3 Ansiblex known').waitFor({ timeout: 60_000 });
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^Remove/ })
      .last()
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/4-list-${width}.png`, scale: 'css' });
    await page.keyboard.press('Escape');
  }

  await setSetting(page, 'routeShipTypeId', ARCHON);
  await show(page, route(HOME, AWAY), '5-capital');
});
