import type { Page } from '@playwright/test';
import { test, expect, DESKTOP } from './support/testBase';
import { signInAndGoto } from './support/authSeed';
import { expectNoPageOverflow } from './support/overflow';

const COLD_LOAD = { timeout: 15_000 };
const SMALL_PHONE = { width: 320, height: 700 };
const WIDE_TABLET = { width: 1366, height: 1024 };

const trigger = (page: Page) => page.getByRole('button', { name: 'All sections' });
const industryTab = (page: Page, name: string) =>
  page.getByRole('tablist', { name: 'Industry' }).getByRole('tab', { name, exact: true });

async function choose(page: Page, name: string) {
  await trigger(page).tap();
  await page.getByRole('menuitemradio', { name, exact: true }).tap();
  await expect(page.getByRole('menu')).toHaveCount(0);
}

test.describe('All sections on touch', () => {
  test.use({ hasTouch: true, viewport: SMALL_PHONE });

  test('reaches every Industry tab without a swipe and keeps it in view', async ({ page }) => {
    await signInAndGoto(page, './industry/plans');
    await expect(trigger(page)).toBeVisible(COLD_LOAD);
    await expectNoPageOverflow(page);

    await choose(page, 'Opportunities');
    await expect(page).toHaveURL(/\/industry\/opportunities/);
    await expect(industryTab(page, 'Opportunities')).toHaveAttribute('aria-selected', 'true');
    await expect(industryTab(page, 'Opportunities')).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByRole('tabpanel')).toBeVisible();

    await choose(page, 'BPC Sourcing');
    await expect(page).toHaveURL(/\/industry\/sourcing/);
    await expect(industryTab(page, 'BPC Sourcing')).toBeInViewport({ ratio: 0.99 });

    await page.goBack();
    await expect(industryTab(page, 'Opportunities')).toBeInViewport({ ratio: 0.99 });
  });

  test('keeps a deep-linked last tab in view through a rotation', async ({ page }) => {
    await signInAndGoto(page, './industry/opportunities');
    const tab = page.getByRole('tab', { name: 'Opportunities' });
    await expect(trigger(page)).toBeVisible(COLD_LOAD);
    await expect(tab).toBeInViewport({ ratio: 0.99 });
    await choose(page, 'Build Plans');
    await expect(page).toHaveURL(/\/industry\/plans/);
    await choose(page, 'Opportunities');
    await expect(page).toHaveURL(/\/industry\/opportunities/);

    await page.setViewportSize(WIDE_TABLET);
    await expect(trigger(page)).toHaveCount(0);
    await page.setViewportSize(SMALL_PHONE);
    await expect(trigger(page)).toBeVisible();
    await expect(tab).toBeInViewport({ ratio: 0.99 });
  });

  test('closes on Escape, returns focus, and leaves swipe and arrow keys working', async ({
    page,
  }) => {
    await signInAndGoto(page, './industry/plans');
    await trigger(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger(page)).toBeFocused();

    const scroller = page.locator('.tab-scroller').first();
    await scroller.evaluate((element) => element.scrollTo({ left: element.scrollWidth }));
    await expect(industryTab(page, 'Opportunities')).toBeInViewport({ ratio: 0.99 });

    await industryTab(page, 'Build Plans').focus();
    await page.keyboard.press('End');
    await expect(page).toHaveURL(/\/industry\/opportunities/);
    await expect(industryTab(page, 'Opportunities')).toBeInViewport({ ratio: 0.99 });
  });

  test('stays a plain strip when the tabs fit', async ({ page }) => {
    await page.setViewportSize(WIDE_TABLET);
    await signInAndGoto(page, './industry/plans');
    await expect(industryTab(page, 'Opportunities')).toBeVisible(COLD_LOAD);
    await expect(trigger(page)).toHaveCount(0);
  });
});

test('a mouse desktop gets no All sections control', async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await signInAndGoto(page, './industry/plans');
  await expect(industryTab(page, 'Opportunities')).toBeVisible(COLD_LOAD);
  await expect(trigger(page)).toHaveCount(0);
});
