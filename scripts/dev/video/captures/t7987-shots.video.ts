import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { STATIONS } from '../world/cast';
import { T } from '../world/catalog';
import { bookAt, tick4 } from '../world/market';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7987-shots';
mkdirSync(OUT, { recursive: true });

const PASTE = [
  'Damage Control II\t25',
  'Warp Disruptor II\t125',
  'Hammerhead II\t200',
  'Large Shield Extender II\t30',
  'Stasis Webifier II\t10',
  'Tritanium\t2500000',
].join('\n');

const SELL_LEVELS: Record<number, readonly (readonly [ratio: number, units: number])[]> = {
  [T.damageControlII]: [
    [1, 1],
    [1.35, 400],
  ],
  [T.warpDisruptorII]: [
    [1, 15],
    [1.02, 25],
  ],
  [T.hammerheadII]: [],
  [T.largeShieldExtenderII]: [[1, 500]],
  [T.stasisWebifierII]: [[1, 2]],
  [T.tritanium]: [[1, 90_000_000]],
};

async function installThinBooks(page: Page): Promise<void> {
  await page.route(/\/markets\/10000002\/orders/, async (route) => {
    const typeId = Number(new URL(route.request().url()).searchParams.get('type_id'));
    const levels = SELL_LEVELS[typeId];
    if (!levels) return route.fallback();
    const book = bookAt(STATIONS.jita, typeId);
    const template = book.find((order) => !order.is_buy_order)!;
    const sells = levels.map(([ratio, units], index) => ({
      ...template,
      order_id: 7_900_000_000 + typeId * 10 + index,
      price: tick4(template.price * ratio),
      volume_total: units,
      volume_remain: units,
    }));
    await route.fulfill({
      json: [...sells, ...book.filter((order) => order.is_buy_order)],
      headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    });
  });
}

const VIEWS = [
  { name: '1440', width: 1440, height: 900, touch: false },
  { name: '390', width: 390, height: 844, touch: true },
] as const;

for (const view of VIEWS) {
  test.describe(view.name, () => {
    test.use({ hasTouch: view.touch, isMobile: view.touch });
    test(`appraisal sell depth ${view.name}`, async ({ page }) => {
      const table = page
        .getByRole('table', { name: 'Appraisal' })
        .or(page.locator('table'))
        .first();
      const shot = async (state: string) => {
        await page.waitForTimeout(900);
        const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
        if (await dismiss.isVisible()) await dismiss.click();
        await page.screenshot({ path: `${OUT}/${state}-${view.name}.png`, scale: 'css' });
      };
      const tableShot = async (state: string) => {
        await table.evaluate((node) => node.scrollIntoView({ block: 'center' }));
        await shot(state);
      };
      await page.setViewportSize({ width: view.width, height: view.height });
      await hideSandboxNoise(page);
      await openWorld(page, './market/appraisal', {
        warm: false,
        before: installThinBooks,
        settings: [{ key: 'appraisalMinusOwned', value: { enabled: true } }],
      });
      await page.locator('#market-appraisal-text').fill(PASTE);
      await page.getByRole('button', { name: 'Appraise', exact: true }).click();
      await expect(table).toBeVisible({ timeout: 60_000 });
      await expect(page.getByText(/Live prices/).first()).toBeVisible({ timeout: 60_000 });
      await expect(page.getByText(/\d+ owned/).first()).toBeAttached({ timeout: 60_000 });
      await tableShot('owned-on');
      const edit = page.getByRole('button', { name: /Edit list/ });
      if (await edit.isVisible()) await edit.click();
      const minusOwned = page.getByRole('checkbox', { name: /Minus what I own/ });
      await minusOwned.uncheck();
      await tableShot('owned-off');
      await minusOwned.check();
      await expect(page.getByText(/\d+ owned/).first()).toBeAttached();
      for (const [name, state] of [
        ['Warp Disruptor II', 'short'],
        ['Damage Control II', 'wall'],
        ['Hammerhead II', 'none'],
      ] as const) {
        const mark = table
          .getByRole('row', { name: new RegExp(name) })
          .getByText('!', { exact: true });
        if ((await mark.count()) === 0) continue;
        await mark.evaluate((node) => node.scrollIntoView({ block: 'center', inline: 'center' }));
        if (view.touch) await mark.tap();
        else await mark.hover();
        await expect(page.getByRole('tooltip')).toBeVisible();
        await shot(`hint-${state}`);
        await page.keyboard.press('Escape');
        await page.mouse.move(0, 0);
      }
    });
  });
}
