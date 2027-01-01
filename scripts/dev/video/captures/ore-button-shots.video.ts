import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { MIRA } from '../world/cast';
import { worldNow } from '../world/clock';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/ore-button-shots';
mkdirSync(OUT, { recursive: true });

const WIDTHS = [1440, 1280, 1024, 768, 390];
const LAYOUTS = ['sections', 'tree', 'run'];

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

async function shootMaterials(
  page: Page,
  path: string,
  title: RegExp,
  name: string,
  layout: string
) {
  await setSetting(page, 'materialsLayout', layout);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(path);
  const heading = page.getByRole('heading', { name: title }).first();
  await heading.waitFor();
  await page.waitForTimeout(3000);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.waitForTimeout(400);
    await heading.evaluate((el) => {
      el.scrollIntoView({ block: 'start' });
      window.scrollBy(0, -140);
    });
    await page.waitForTimeout(200);
    const header = await heading.evaluate((el) => {
      const box = el.closest('header')!;
      return {
        height: box.offsetHeight,
        overflow: box.scrollWidth - box.clientWidth,
        titleCut: el.scrollWidth - el.clientWidth,
      };
    });
    console.log(`${name} ${layout} ${width} ${JSON.stringify(header)}`);
    await page.screenshot({ path: `${OUT}/${name}-${layout}-${width}.png` });
    const more = page.getByRole('button', { name: 'Materials actions' });
    if (width < 1024 && (await more.count()) > 0) {
      await more.click();
      await page.getByRole('menuitem', { name: 'Source minerals and ice' }).waitFor();
      await page.waitForTimeout(200);
      await page.screenshot({ path: `${OUT}/${name}-${layout}-${width}-menu.png` });
      await page.keyboard.press('Escape');
    }
  }
}

test.describe.configure({ mode: 'parallel' });

async function openPlans(page: Page) {
  await openWorld(page, './industry/plans', { active: 'mira', warm: true });
  await hideSandboxNoise(page);
  await setSetting(page, 'sync.industryBuildGroups', {
    [MIRA.id]: [{ id: 'g1', name: 'Doctrine', order: 0 }],
  });
  await putRows(page, 'buildPlans', [
    plan('solo', 'Hurricane', 24703),
    plan('p1', 'Hurricane', 24703, { buildGroupId: 'g1' }),
    plan('p2', 'Drake', 24699, { buildGroupId: 'g1' }),
  ]);
}

for (const layout of LAYOUTS) {
  test(`plan ${layout}`, async ({ page }) => {
    await openPlans(page);
    await shootMaterials(page, './industry/plans/solo', /^Materials/, 'plan', layout);
  });
  test(`group ${layout}`, async ({ page }) => {
    await openPlans(page);
    await shootMaterials(
      page,
      './industry/groups/g1',
      /^Everything this group needs/,
      'group',
      layout
    );
  });
}
