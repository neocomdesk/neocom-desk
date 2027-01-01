import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/tfeedback-shots';
const BEFORE = process.env.SHOTS_BEFORE === '1';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

async function open(page: Page, path: string, heading: string) {
  await hideSandboxNoise(page);
  await openWorld(page, path, { warm: false });
  await page.getByRole('heading', { name: heading }).first().waitFor({ timeout: 120_000 });
}

async function answerFeedback(page: Page, status: number, body: object) {
  await page.route('**/alertsCall', (route) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      body: JSON.stringify(body),
    })
  );
}

for (const [size, { viewport, hasTouch }] of Object.entries(SIZES)) {
  test.describe(size, () => {
    test.use({ viewport, hasTouch });
    const more = async (page: Page) => {
      if (size === 'mobile') await page.getByRole('button', { name: /^More/ }).click();
    };
    const openDialog = async (page: Page) => {
      await more(page);
      await page.getByRole('button', { name: 'Send feedback' }).first().click();
      await page.getByRole('textbox', { name: 'What happened?' }).waitFor();
    };

    test(`help support ${size}`, async ({ page }) => {
      await open(page, './help/support', 'Help & FAQ');
      await shoot(page, `help-${size}`);
    });

    test(`navigation ${size}`, async ({ page }) => {
      await open(page, './wallet/balance', 'Wallet');
      await more(page);
      if (size === 'mobile' && !BEFORE) {
        await page.getByRole('button', { name: 'Send feedback' }).scrollIntoViewIfNeeded();
      }
      await shoot(page, `nav-${size}`);
    });

    test(`dialog ${size}`, async ({ page }) => {
      test.skip(BEFORE);
      await open(page, './wallet/balance', 'Wallet');
      await openDialog(page);
      await shoot(page, `dialog-${size}`);
      await answerFeedback(page, 500, { error: { status: 'UNAVAILABLE', message: 'x' } });
      await page
        .getByRole('textbox', { name: 'What happened?' })
        .fill('Wallet journal shows yesterday’s entries twice after a refresh.');
      await page.getByRole('button', { name: 'Send', exact: true }).click();
      await page.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 30_000 });
      await shoot(page, `failed-${size}`);
      await page.unroute('**/alertsCall');
      await answerFeedback(page, 200, { result: { sent: true } });
      await page.getByRole('button', { name: 'Try again' }).click();
      await page.getByText('Feedback sent. Thank you.').first().waitFor({ timeout: 30_000 });
      await shoot(page, `sent-${size}`);
    });

    test(`error screen ${size}`, async ({ page }) => {
      test.skip(BEFORE);
      await page.route('**/src/routes/Wallet.tsx*', (route) => route.abort());
      await hideSandboxNoise(page);
      await openWorld(page, './wallet/balance', { warm: false });
      await page
        .getByRole('heading', { name: 'Something went wrong' })
        .waitFor({ timeout: 120_000 });
      await shoot(page, `error-${size}`);
    });
  });
}
