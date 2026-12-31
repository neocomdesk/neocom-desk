import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { MIRA } from '../world/cast';
import { worldNow } from '../world/clock';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/materials-declutter-shots';
mkdirSync(OUT, { recursive: true });

const WIDTHS = [1440, 1280, 1250, 1024, 768, 390];
const LAYOUTS = ['sections', 'tree', 'run'];
const MUNINN = [11530, 11542, 11548, 629, 16673];

const plan = (id: string, name: string, blueprintTypeID: number, extra: object = {}) => ({
  id,
  characterId: MIRA.id,
  name,
  blueprintTypeID,
  runs: 5,
  me: 10,
  te: 20,
  facility: 'npcStation',
  rigLevel: 'none',
  security: 'highsec',
  hubId: 'jita',
  materialSourcing: {},
  updatedAt: worldNow(),
  ...extra,
});

async function open(page: Page, id: string, layout: string) {
  await openWorld(page, './industry/plans', { active: 'mira', warm: true });
  await hideSandboxNoise(page);
  await putRows(page, 'buildPlans', [
    plan('flat', 'Hurricane', 24703),
    plan('deep', 'Muninn', 12016, {
      runs: 2,
      me: 2,
      te: 4,
      buildHere: MUNINN,
      buildStrategy: 'custom',
      includeReactions: true,
    }),
  ]);
  await setSetting(page, 'materialsLayout', layout);
  await page.goto(`./industry/plans/${id}`);
}

test.describe.configure({ mode: 'parallel' });

for (const id of ['flat', 'deep']) {
  for (const layout of LAYOUTS) {
    test(`${id} ${layout}`, async ({ page }) => {
      await open(page, id, layout);
      const heading = page.getByRole('heading', { name: /^Materials/ }).first();
      await heading.waitFor();
      await page.waitForTimeout(3000);
      const panel = heading.locator('xpath=ancestor::section[1]');
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
        await page.waitForTimeout(500);
        const box = await panel.boundingBox();
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        console.log(`${id} ${layout} ${width} panel ${box?.height} page overflow ${overflow}`);
        await panel.screenshot({ path: `${OUT}/${id}-${layout}-${width}.png` });
      }
    });
  }
}

for (const width of [1440, 390]) {
  test(`open states ${width}`, async ({ page }) => {
    await open(page, 'deep', 'sections');
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.getByRole('button', { name: /^Use assets for all/ }).waitFor();
    await page.waitForTimeout(3000);
    await page.getByRole('button', { name: /^(Options|Materials options)$/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/options-${width}.png` });
    await page.keyboard.press('Escape');
    const more = page
      .getByRole('button', { name: /^More actions for (Morphite|Phenolic)/ })
      .first();
    await more.scrollIntoViewIfNeeded();
    await more.click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/menu-${width}.png` });
  });
}
