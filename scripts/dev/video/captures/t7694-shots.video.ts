import { expect, test, type Page, type Route } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { DAY_MS } from '../../../../src/lib/age';
import { switchLanguage } from '../kit/languageShots';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7694-shots';
mkdirSync(OUT, { recursive: true });

const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'] as const;
const SIZES = [
  { name: '1440', viewport: { width: 1440, height: 900 }, hasTouch: false },
  { name: '390', viewport: { width: 390, height: 844 }, hasTouch: true },
];

const json = (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*', 'x-pages': '1' },
    body: JSON.stringify(body),
  });

const when = (days: number) => new Date(Date.now() - days * DAY_MS).toISOString();

const BUYS: [number, number, number, number][] = [
  [4247, 6200, 25_000, 3],
  [4247, 5100, 26_000, 12],
  [4246, 4800, 24_000, 21],
  [4051, 3000, 25_500, 27],
  [4247, 4000, 24_500, 36],
  [4246, 3900, 25_000, 48],
  [34, 9_000_000, 5.2, 5],
  [35, 2_500_000, 12, 16],
  [34, 6_000_000, 5, 40],
  [24702, 1, 410_000_000, 9],
  [24702, 1, 405_000_000, 44],
  [2048, 12, 1_900_000, 7],
  [12076, 8, 750_000, 19],
  [2048, 10, 1_850_000, 38],
  [4247, 3000, 24_000, 55],
  [34, 4_000_000, 5, 58],
  [24702, 1, 400_000_000, 61],
];

const TRANSACTIONS = BUYS.map(([typeId, quantity, unitPrice, days], i) => ({
  transaction_id: 7_564_000 + i,
  date: when(days),
  type_id: typeId,
  unit_price: unitPrice,
  quantity,
  is_buy: true,
  client_id: 90000001,
  location_id: 60003760,
  journal_ref_id: 7_564_100 + i,
}));

const FEES: [string, number, number][] = [
  ['industry_job_tax', -64_000_000, 4],
  ['industry_job_tax', -52_000_000, 14],
  ['industry_job_tax', -30_000_000, 39],
  ['brokers_fee', -18_000_000, 6],
  ['brokers_fee', -22_000_000, 33],
  ['transaction_tax', -41_000_000, 6],
  ['office_rental_fee', -95_000_000, 10],
  ['office_rental_fee', -95_000_000, 40],
  ['contract_price', -260_000_000, 11],
  ['contract_price', -140_000_000, 45],
  ['player_donation', -300_000_000, 8],
  ['player_donation', -150_000_000, 22],
  ['player_donation', -90_000_000, 50],
  ['industry_job_tax', -20_000_000, 56],
  ['office_rental_fee', -90_000_000, 62],
];

const JOURNAL = [
  ...FEES.map(([ref, amount, days], i) => ({
    id: 7_564_300 + i,
    date: when(days),
    ref_type: ref,
    amount,
    balance: 12_400_000_000,
    description: 'x',
    first_party_id: 90000001,
    second_party_id: 98000001,
  })),
  ...TRANSACTIONS.map((t) => ({
    id: t.journal_ref_id,
    date: t.date,
    ref_type: 'market_transaction',
    amount: -t.unit_price * t.quantity,
    balance: 12_400_000_000,
    description: 'x',
  })),
].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

async function open(page: Page, path: string, settings: { key: string; value: unknown }[] = []) {
  await hideSandboxNoise(page);
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    overview: false,
    settings,
    before: async (p) => {
      await p.route(/esi\.evetech\.net\/characters\/\d+\/roles/, (r) =>
        json(r, { roles: ['Director', 'Accountant'] })
      );
      await p.route(/esi\.evetech\.net\/.*corporations\/\d+\/wallets\/1\/journal/, (r) =>
        json(r, JOURNAL)
      );
      await p.route(/esi\.evetech\.net\/.*corporations\/\d+\/wallets\/1\/transactions/, (r) =>
        json(r, TRANSACTIONS)
      );
    },
  });
}

const layout = {
  key: 'sync.corpOverviewLayout',
  value: {
    version: 1,
    widgets: [
      {
        id: 'w0',
        kind: 'corpWallet',
        size: 'L',
        view: 'table',
        scope: 'header',
        show: 'divisions',
      },
    ],
  },
};

for (const { name, viewport, hasTouch } of SIZES) {
  test.describe(name, () => {
    test.use({ viewport, hasTouch, timezoneId: 'America/Chicago' });
    test(`all languages ${name}`, async ({ page }) => {
      await open(page, './corp', [layout]);
      const trigger = page.locator('main button[aria-haspopup="menu"]').last();
      const table = page.locator('main table').first();
      await table.waitFor({ timeout: 90_000 });
      for (const locale of LOCALES) {
        const menu = JSON.parse(readFileSync(`src/i18n/locales/${locale}.json`, 'utf8')).overview
          .menu.showChoice;
        await switchLanguage(page, locale);
        await page.waitForTimeout(800);
        const divisions = await table.innerText();
        const choose = async (label: string) => {
          await trigger.click();
          await page.getByRole('menuitemradio', { name: label, exact: true }).click();
        };
        await choose(menu.spending);
        await expect.poll(() => table.innerText(), { timeout: 30_000 }).not.toBe(divisions);
        await expect(table.getByRole('row').nth(1)).toBeVisible();
        await page.waitForTimeout(800);
        await trigger.click();
        const item = page.getByRole('menuitemradio', { name: menu.spending, exact: true });
        await expect(item).toHaveAttribute('aria-checked', 'true');
        await expect(page.getByRole('menu')).not.toContainText('overview.menu');
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${OUT}/${locale}-${name}.png`, scale: 'css' });
        await page.keyboard.press('Escape');
        await choose(menu.divisions);
        await expect.poll(() => table.innerText(), { timeout: 30_000 }).toBe(divisions);
      }
    });
  });
}

test('contact sheet', async ({ page }) => {
  const cell = (file: string, width: number) =>
    `<figure style="margin:0"><img width="${width}" src="data:image/png;base64,${readFileSync(`${OUT}/${file}.png`).toString('base64')}"><figcaption>${file}</figcaption></figure>`;
  const rows = LOCALES.map(
    (l) =>
      `<div style="display:flex;gap:8px;margin-bottom:8px">${cell(`${l}-1440`, 720)}${cell(`${l}-390`, 208)}</div>`
  );
  await page.setViewportSize({ width: 960, height: 600 });
  await page.setContent(
    `<body style="margin:8px;background:#000;color:#fff;font:14px sans-serif">${rows.join('')}</body>`
  );
  await page.screenshot({ path: `${OUT}/contact-sheet.jpg`, fullPage: true, quality: 80 });
});
