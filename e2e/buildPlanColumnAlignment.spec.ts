import type { Page } from '@playwright/test';
import { test, expect } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { CHARACTER_ID } from './support/fixtureData';

const GROUP_NAME = 'Test Group';
const PLAN_NAME = 'Aligned Plan';

async function seed(page: Page): Promise<void> {
  await page.evaluate(
    async ({ characterId, groupName, planName }) => {
      const database = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      await new Promise<void>((resolve, reject) => {
        const tx = database.transaction(['settings', 'buildPlans'], 'readwrite');
        tx.objectStore('settings').put({
          key: 'sync.industryBuildGroups',
          value: { [characterId]: [{ id: 'g1', name: groupName, order: 0 }] },
        });
        tx.objectStore('buildPlans').put({
          id: 'plan-1',
          characterId,
          name: planName,
          blueprintTypeID: 691,
          runs: 1,
          me: 0,
          te: 0,
          facility: 'npcStation',
          rigLevel: 'none',
          security: 'highsec',
          hubId: 'jita',
          updatedAt: Date.now(),
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      database.close();
    },
    { characterId: CHARACTER_ID, groupName: GROUP_NAME, planName: PLAN_NAME }
  );
}

async function rightEdge(scope: ReturnType<Page['locator']>, widthClass: string, index = 0) {
  const box = await scope.locator(`span.shrink-0.${widthClass}:visible`).nth(index).boundingBox();
  expect(box).not.toBeNull();
  return box!.x + box!.width;
}

for (const width of [1440, 1024]) {
  test(`Build Plans column labels line up with plan and group cells at ${width}px`, async ({
    page,
  }) => {
    await signInAndGoto(page);
    await seed(page);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('./industry');

    const strip = page.locator('div.border-b.bg-panel-2').filter({ hasText: /profit/i });
    await expect(strip).toBeVisible();
    const planRow = page.locator('li').filter({ hasText: PLAN_NAME });
    const groupRow = page.locator('li').filter({ hasText: GROUP_NAME });
    await expect(planRow).toBeVisible();
    await expect(groupRow).toBeVisible();

    const edge = (scope: ReturnType<Page['locator']>, column: string) =>
      rightEdge(scope, 'w-24', column === 'Sells for' ? 0 : column === 'Profit' ? 1 : -1);
    const columns = width >= 1440 ? ['Sells for', 'Profit', 'Call'] : ['Call'];
    for (const column of columns) {
      const label = await edge(strip, column);
      for (const row of [planRow, groupRow]) {
        expect(Math.abs(label - (await edge(row, column)))).toBeLessThanOrEqual(1);
      }
    }
    for (const widthClass of ['w-12', 'w-16']) {
      const label = await rightEdge(strip, widthClass);
      expect(Math.abs(label - (await rightEdge(planRow, widthClass)))).toBeLessThanOrEqual(1);
    }
  });
}
