import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN } from '../world/cast';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/group-page-shots';
mkdirSync(OUT, { recursive: true });

const BEFORE = process.env.SHOT_PHASE === 'before';
const GROUP_ID = 'group-page';

const plan = (id: string, name: string, blueprintTypeID: number, runs: number) => ({
  id,
  characterId: ARDEN.id,
  name,
  blueprintTypeID,
  runs,
  me: 10,
  te: 20,
  facility: 'npcStation',
  rigLevel: 'none',
  security: 'highsec',
  hubId: 'jita',
  materialSourcing: {},
  updatedAt: Date.now(),
  buildGroupId: GROUP_ID,
});

async function settled(page: Page) {
  await expect(
    page
      .getByRole('link', { name: 'Tritanium', exact: true })
      .or(page.getByText('Tritanium', { exact: true }))
      .first()
  ).toBeVisible({ timeout: 120_000 });
  await page.waitForTimeout(5000);
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css', fullPage: true });
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 1100 }, hasTouch: false, isMobile: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);

    test('group and plan', async ({ page }) => {
      await hideSandboxNoise(page);
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await openWorld(page, './industry', {
        overview: false,
        warm: false,
        settings: [
          {
            key: 'sync.industryBuildGroups',
            value: {
              [ARDEN.id]: [
                { id: GROUP_ID, name: 'Pasted items', order: 0, ownedStock: { 35: 2000 } },
              ],
            },
          },
        ],
      });
      await putRows(page, 'buildPlans', [
        plan('gp-rifter', 'Rifter', 691, 10),
        plan('gp-drake', 'Drake', 24699, 1),
        plan('gp-hobgoblin', 'Hobgoblin I', 2455, 20),
      ]);
      await page.goto(`./industry/groups/${GROUP_ID}`);
      await settled(page);
      await shoot(page, `group-${size}`);
      if (!BEFORE) {
        await page.getByRole('button', { name: /^(Options|Materials options)$/ }).click();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${OUT}/options-${size}.png`, scale: 'css' });
        await page.keyboard.press('Escape');
      }
      await page.goto('./industry/plans/gp-rifter');
      await settled(page);
      await shoot(page, `plan-${size}`);
    });
  });
}
