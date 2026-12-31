import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';
import { putRows } from '../world/seed';
import { bookAt } from '../world/market';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t7748-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = { desktop: { width: 1440, height: 1200 }, mobile: { width: 390, height: 844 } };
const HURRICANE_BLUEPRINT = 24703;

const STATION_BY_REGION: Record<string, number> = {
  '10000002': 60003760,
  '10000043': 60008494,
  '10000032': 60011866,
  '10000030': 60004588,
  '10000042': 60005686,
};

async function books(page: Page) {
  await page.route(/\/markets\/\d+\/orders/, async (route) => {
    const url = new URL(route.request().url());
    const region = url.pathname.match(/markets\/(\d+)/)![1]!;
    const station = STATION_BY_REGION[region];
    if (!station) return route.fallback();
    if (region === '10000042') return route.fulfill({ status: 404, json: { error: 'x' } });
    const units = region === '10000030' ? 1 : 500_000_000;
    const factor = region === '10000043' ? 0.96 : region === '10000032' ? 1.05 : 1;
    const orders = bookAt(60003760, Number(url.searchParams.get('type_id'))).map((order) => ({
      ...order,
      location_id: station,
      price: order.price * factor,
      volume_remain: units,
    }));
    await route.fulfill({ json: orders, headers: { 'x-pages': '1' } });
  });
}

async function openDialog(page: Page, id: string, characterId: number, runs: number) {
  await putRows(page, 'buildPlans', [
    {
      id,
      characterId,
      name: 'Hurricane',
      blueprintTypeID: HURRICANE_BLUEPRINT,
      runs,
      me: 10,
      te: 20,
      facility: 'npcStation',
      rigLevel: 'none',
      security: 'highsec',
      hubId: 'jita',
      materialSourcing: {},
      updatedAt: Date.now(),
    },
  ]);
  await page.goto(`./industry/plans/${id}`);
  await page.getByRole('button', { name: 'Source minerals and ice' }).click();
  await page
    .getByRole('dialog')
    .getByRole('heading', { name: /^Reprocess/ })
    .waitFor();
  await page.waitForTimeout(3000);
}

test('compare hubs', async ({ page }) => {
  await openWorld(page, './industry/plans', { active: 'mira', warm: true, before: books });
  await hideSandboxNoise(page);
  for (const [label, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await openDialog(page, `hubs-${label}`, 90000011, 40);
    const dialog = page.getByRole('dialog');
    const ticked = dialog.getByRole('checkbox', { checked: true });
    while ((await ticked.count()) > 0) {
      await ticked.first().click();
      await page.waitForTimeout(300);
    }
    await page.waitForTimeout(3000);
    const button = dialog.getByRole('button', { name: 'Check prices' });
    await button.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${label}-ask.png` });
    await button.click();
    await dialog.getByRole('button', { name: 'Check again' }).waitFor({ timeout: 60_000 });
    const table = dialog
      .getByRole('table', { name: 'Compare hubs' })
      .or(dialog.getByRole('list', { name: 'Compare hubs' }));
    await table.first().evaluate((el) => {
      let box = el.parentElement;
      while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
      box?.scrollBy(0, el.getBoundingClientRect().top - box.getBoundingClientRect().top - 48);
    });
    await page.screenshot({ path: `${OUT}/${label}-results.png` });
    await dialog.getByText('Amarr', { exact: true }).last().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${label}-expanded.png` });
    await dialog.getByRole('button', { name: /How this/ }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${OUT}/${label}-end.png` });
  }
});
