import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { detailFor, type Colony } from '../../../../e2e/support/piColonies';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA, SYSTEMS } from '../world/cast';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7988-shots';
mkdirSync(OUT, { recursive: true });

const FUEL_BLOCK_BLUEPRINT = 4314;

const BEFORE = process.env.SHOT_PHASE === 'before';

const ALT_COLONIES: Colony[] = [40087933, 40087938, 40087944].map((planetId) => ({
  planetId,
  systemId: SYSTEMS.tunttaras,
  type: 'gas',
  level: 4,
  extracts: [2310],
  heads: 8,
}));

const plan = () => ({
  id: 't7988-solo',
  characterId: ARDEN.id,
  name: 'Nitrogen Fuel Block',
  blueprintTypeID: FUEL_BLOCK_BLUEPRINT,
  runs: 200,
  me: 10,
  te: 20,
  facility: 'npcStation',
  rigLevel: 'none',
  security: 'highsec',
  hubId: 'jita',
  materialSourcing: {},
  updatedAt: Date.now(),
});

async function altOxygenColonies(page: Page) {
  await page.route(`https://esi.evetech.net/characters/${MIRA.id}/planets**`, (route) => {
    const planetId = /\/planets\/(\d+)\/?$/.exec(new URL(route.request().url()).pathname)?.[1];
    const colony = ALT_COLONIES.find((each) => each.planetId === Number(planetId));
    const body = planetId
      ? detailFor(colony!, Date.now())
      : ALT_COLONIES.map((each) => ({
          solar_system_id: each.systemId,
          planet_id: each.planetId,
          planet_type: each.type,
          owner_id: MIRA.id,
          last_update: new Date(Date.now() - 3_600_000).toISOString(),
          upgrade_level: each.level,
          num_pins: 4,
        }));
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify(body) });
  });
}

async function open(page: Page, allCharacters: boolean) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, './planetary-industry', {
    pi: true,
    overview: false,
    warm: false,
    before: allCharacters ? altOxygenColonies : undefined,
    settings: allCharacters ? [{ key: 'piColoniesShowAlts', value: true }] : [],
  });
  await expect(page.getByText('Nourvukaiken', { exact: false }).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.waitForTimeout(8000);
  await putRows(page, 'buildPlans', [plan()]);
  await page.goto('./industry/plans/t7988-solo');
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 1100 }, hasTouch: false, isMobile: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);

    for (const [state, allCharacters] of [
      ['plan', false],
      ['plan-all-characters', true],
    ] as const) {
      if (BEFORE && allCharacters) continue;
      test(state, async ({ page }) => {
        await open(page, allCharacters);
        const row = page
          .locator(size === '1440' ? 'tr' : 'li')
          .filter({ has: page.getByRole('link', { name: 'Oxygen', exact: true }) })
          .first();
        const marker = row.getByRole('img', { name: /^Suggestion/ });
        await expect(marker).toBeVisible({ timeout: 90_000 });
        await page.waitForTimeout(4000);
        await marker.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(700);
        if (size === '1440') await marker.hover();
        else await marker.tap();
        const tooltip = page.getByRole('tooltip').first();
        await expect(tooltip).toBeAttached();
        if (!BEFORE) await expect(tooltip).toContainText('Your colonies make this');
        await page.waitForTimeout(900);
        console.log('TOOLTIP', size, state, await tooltip.textContent());
        await page.screenshot({ path: `${OUT}/${state}-tooltip-${size}.png`, scale: 'css' });
      });
    }
  });
}
