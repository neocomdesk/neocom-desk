import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { VETERAN } from '../scenes/personas/data';
import { portraitSvg } from '../world/portraits';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7852-shots';
mkdirSync(OUT, { recursive: true });

const ROSTER = VETERAN.slice(0, 10);
const STARRED = [ROSTER[5], ROSTER[8]];
const SEARCH = 'ask';

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 960 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);
    test('switcher', async ({ page }) => {
      await hideSandboxNoise(page);
      await openWorld(page, './skills', {
        overview: false,
        warm: false,
        before: async (target) => {
          await target.route('https://images.evetech.net/characters/**', async (route) => {
            const id = Number(/characters\/(\d+)/.exec(route.request().url())?.[1]);
            const name = ROSTER.find((member) => member.id === id)?.name ?? 'Unknown';
            await route.fulfill({
              contentType: 'image/svg+xml',
              headers: { 'access-control-allow-origin': '*' },
              body: portraitSvg(name, 'characters', id),
            });
          });
        },
      });
      await putRows(
        page,
        'characters',
        ROSTER.map((member, index) => ({
          characterId: member.id,
          name: member.name,
          ownerHash: member.ownerHash,
          addedAt: index + 1,
        }))
      );
      await setSetting(
        page,
        'characters.starred',
        STARRED.map((member) => member.id)
      );
      await page.reload();
      if (size === '390') {
        await page
          .getByRole('navigation', { name: 'Mobile navigation' })
          .getByRole('button', { name: 'More' })
          .click();
      }
      await page.getByRole('button', { name: 'Characters', exact: true }).click();
      const list = page.getByRole('dialog', { name: 'Characters', exact: true });
      await expect(list.getByRole('listitem')).toHaveCount(ROSTER.length);
      await page.waitForTimeout(1500);
      console.log(
        size,
        'starred',
        STARRED.map((member) => member.name)
      );
      console.log(size, await list.getByRole('listitem').allInnerTexts());
      await page.screenshot({ path: `${OUT}/switcher-${size}.png` });
      await list.getByRole('searchbox').fill(SEARCH);
      await page.waitForTimeout(500);
      console.log(size, 'search', await list.getByRole('listitem').allInnerTexts());
      await page.screenshot({ path: `${OUT}/switcher-search-${size}.png` });
    });
  });
}
