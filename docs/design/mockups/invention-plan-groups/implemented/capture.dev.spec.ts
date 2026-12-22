import { test, expect, PHONE } from '../../../../../e2e/support/testBase';
import { signInAndGoto } from '../../../../../e2e/support/authSeed';
import { CHARACTER_ID } from '../../../../../e2e/support/fixtureData';

for (const [label, size] of [
  ['desktop', { width: 1440, height: 800 }],
  ['mobile', PHONE],
] as const) {
  test(`drag an invention plan ${label}`, async ({ page }) => {
    await signInAndGoto(page);
    await page.evaluate(async (characterId) => {
      const database = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('neocom');
        request.onsuccess = () => resolve(request.result);
      });
      await new Promise<void>((resolve) => {
        const tx = database.transaction(['settings', 'buildPlans'], 'readwrite');
        tx.objectStore('settings').put({
          key: 'sync.industryBuildGroups',
          value: { [characterId]: [{ id: 'g1', name: 'Ishtar line', order: 0 }] },
        });
        const base = {
          characterId,
          runs: 1,
          me: 0,
          te: 0,
          facility: 'npcStation',
          rigLevel: 'none',
          security: 'highsec',
          hubId: 'jita',
          updatedAt: Date.now(),
        };
        const plans = tx.objectStore('buildPlans');
        plans.put({ ...base, id: 'p1', name: 'Rifter', blueprintTypeID: 691, buildGroupId: 'g1' });
        plans.put({
          ...base,
          id: 'p2',
          name: 'Ishtar invention',
          blueprintTypeID: 12006,
          invention: { copyFirst: true, copiesWanted: 2 },
        });
        tx.oncomplete = () => resolve();
      });
      database.close();
    }, CHARACTER_ID);
    await page.setViewportSize(size);
    await page.goto('./industry');
    await page.getByRole('button', { name: 'Show or hide the plans in Ishtar line' }).click();
    const name = page.getByRole('button', { name: 'Ishtar invention', exact: true });
    await expect(name).toBeVisible();
    const shot = (state: string) =>
      page.screenshot({
        path: `docs/design/mockups/invention-plan-groups/implemented/${state}-${label}.png`,
      });
    await shot('ungrouped');
    const handle = page
      .locator('li')
      .filter({ has: name })
      .getByTestId('plan-drag-handle');
    const from = (await handle.boundingBox())!;
    const to = (await page
      .getByRole('button', { name: 'Ishtar line', exact: true })
      .boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 10, to.y + to.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const database = await new Promise<IDBDatabase>((resolve) => {
            const request = indexedDB.open('neocom');
            request.onsuccess = () => resolve(request.result);
          });
          const plan = await new Promise<{ buildGroupId?: string }>((resolve) => {
            const request = database.transaction('buildPlans').objectStore('buildPlans').get('p2');
            request.onsuccess = () => resolve(request.result);
          });
          database.close();
          return plan.buildGroupId;
        })
      )
      .toBe('g1');
    await expect(name).toBeVisible();
    await shot('grouped');
    await page.getByRole('button', { name: /compare/i }).first().click();
    await expect(page.getByRole('checkbox', { name: /Rifter/ })).toBeVisible();
    await shot('compare');
  });
}
