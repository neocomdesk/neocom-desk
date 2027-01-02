import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { MIRA } from '../world/cast';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/plans-list-shots';
mkdirSync(OUT, { recursive: true });

const plan = (
  id: string,
  name: string,
  blueprintTypeID: number,
  runs: number,
  groupId?: string
) => ({
  id,
  characterId: MIRA.id,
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
  ...(groupId && { buildGroupId: groupId }),
});

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false }],
  ['1024', { viewport: { width: 1024, height: 900 }, hasTouch: false, isMobile: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);

    test('plans list', async ({ page }) => {
      await hideSandboxNoise(page);
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await openWorld(page, './industry', {
        active: 'mira',
        overview: false,
        warm: false,
        settings: [
          {
            key: 'sync.industryBuildGroups',
            value: { [MIRA.id]: [{ id: 'g1', name: 'Pasted items', order: 0 }] },
          },
        ],
      });
      await putRows(page, 'buildPlans', [
        plan('p-rifter', 'Rifter', 691, 10, 'g1'),
        plan('p-hob', 'Hobgoblin I', 2455, 20, 'g1'),
        plan('p-drake', 'Drake', 24699, 1),
        plan('p-hurricane', 'Hurricane', 24703, 1),
        plan('p-retriever', 'Retriever', 17479, 1),
        plan('p-lse', 'Large Shield Extender II', 3842, 5),
      ]);
      await page.goto('./industry/plans');
      await expect(page.getByText('Hurricane').first()).toBeVisible({ timeout: 120_000 });
      await page.waitForTimeout(8000);
      await page.screenshot({ path: `${OUT}/list-${size}.png`, scale: 'css', fullPage: true });
      const sell = page.getByRole('button', { name: 'Worth selling' });
      if ((await sell.count()) > 0) {
        await sell.click();
        await page.waitForTimeout(1000);
        await page.screenshot({ path: `${OUT}/sell-${size}.png`, scale: 'css', fullPage: true });
      }
    });
  });
}
