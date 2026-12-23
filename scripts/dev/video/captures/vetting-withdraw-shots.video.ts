import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { CALLABLE_ACTIONS } from '../../../../functions/src/callableManifest';
import {
  createVettingFixture,
  VETTING_FIXTURE_CORPORATION,
  VETTING_FIXTURE_REVIEWS,
} from '../../../../src/storybook/vettingFixture';
import { SAMPLE_ACTIVE_CHARACTER } from '../../../../src/storybook/sampleData';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, CAST, CORPORATION } from '../world/cast';
import { emulatorPorts } from '../world/firebase';
import { CORS, installEmulatorPorts, installMint } from '../world/firebaseRoutes';
import { openWorld } from '../world/world';

test.setTimeout(120_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/vetting-withdraw-shots';
const BASELINE = process.env.SHOTS_BASELINE === '1';
mkdirSync(OUT, { recursive: true });

const DORN = 2_118_000_060;
const JOSS = 2_118_000_004;
const NEW_CORPS: Record<number, string> = {
  98_700_001: 'Tallow Reach Freight',
  98_700_002: 'Quill and Sons',
};
const LEFT = new Map([
  [DORN, 98_700_001],
  [JOSS, 98_700_002],
]);

const asWorld = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value ?? {})
      .replaceAll(String(SAMPLE_ACTIVE_CHARACTER.characterId), String(ARDEN.id))
      .replaceAll(SAMPLE_ACTIVE_CHARACTER.name, ARDEN.name)
      .replaceAll(String(VETTING_FIXTURE_CORPORATION.corporationId), String(CORPORATION.id))
      .replaceAll(VETTING_FIXTURE_CORPORATION.name, CORPORATION.name)
  );

async function installVettingFixture(page: Page): Promise<void> {
  const fixture = createVettingFixture({ extra: 'requests' });
  const known: readonly string[] = CALLABLE_ACTIONS.vetting;
  await page.route('**/vettingCall', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const { action = '', data = {} } =
      (request.postDataJSON() as { data?: { action?: string; data?: { reviewId?: string } } })
        .data ?? {};
    if (!known.includes(action)) return route.abort();
    const id = data.reviewId ?? '';
    const result =
      action === 'openVettingReviewCallable'
        ? await fixture.open(0, 0, id)
        : action === 'withdrawVettingRequestCallable'
          ? await fixture.withdrawRequest(0, 0, id)
          : await fixture.overview(0, 0);
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify({ result: asWorld(result) }),
    });
  });
}

async function installLeavers(page: Page): Promise<void> {
  await page.route('https://esi.evetech.net/**/characters/affiliation**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const ids = route.request().postDataJSON() as number[];
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(
        ids.map((character_id) => ({
          character_id,
          corporation_id: LEFT.get(character_id) ?? CORPORATION.id,
        }))
      ),
    });
  });
  await page.route('https://esi.evetech.net/**/universe/names**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const ids = route.request().postDataJSON() as number[];
    if (!ids.some((id) => NEW_CORPS[id])) return route.fallback();
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(
        ids
          .filter((id) => NEW_CORPS[id])
          .map((id) => ({ id, name: NEW_CORPS[id], category: 'corporation' }))
      ),
    });
  });
}

async function openQueue(page: Page, path = './corp/vetting/open'): Promise<void> {
  page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
  await hideSandboxNoise(page);
  await installEmulatorPorts(page, emulatorPorts(process.env));
  await openWorld(page, path, {
    warm: false,
    before: async (target) => {
      await installMint(
        target,
        Object.fromEntries(CAST.map((member) => [member.id, member.ownerHash]))
      );
      await installVettingFixture(target);
      await installLeavers(target);
    },
  });
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  const shoot = (page: Page, name: string, fullPage = false) =>
    page.screenshot({ path: `${OUT}/${name}-${width}.png`, scale: 'css', fullPage });

  test(`queue ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openQueue(page);
    await page.getByText('Renna Tavik').waitFor({ timeout: 60_000 });
    if (!BASELINE) await page.getByText('Left the corp').first().waitFor();
    await page.waitForTimeout(1200);
    await shoot(page, 'queue', true);
    await page.getByRole('button', { name: /actions.*Ren Halvard/i }).click();
    await page.getByRole('menuitem', { name: 'Copy link' }).waitFor();
    await page.waitForTimeout(400);
    await shoot(page, 'row-menu');
    await page.keyboard.press('Escape');
    if (BASELINE) return;
    const withdraw = page.getByRole('button', { name: /^Withdraw/ });
    await withdraw.evaluate((button) => button.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    await shoot(page, 'left-row');
    await withdraw.click();
    await page.getByText('Withdrew the review of Dorn Kessel').first().waitFor();
    await page.waitForTimeout(400);
    await shoot(page, 'withdrawn-toast');
    await page.getByRole('button', { name: 'Close' }).last().click();
    await page
      .getByRole(width < 768 ? 'button' : 'tab', { name: /^Decided/ })
      .first()
      .click();
    await page.getByText('Dorn Kessel').waitFor();
    await page.waitForTimeout(400);
    await shoot(page, 'decided');
    await page.getByText('Dorn Kessel').click();
    await page.getByText('withdrew').first().waitFor();
    await page.waitForTimeout(400);
    await shoot(page, 'withdrawn-request', true);
  });

  test(`withdraw from the request page ${width}`, async ({ page }) => {
    test.skip(BASELINE);
    await page.setViewportSize({ width, height });
    await openQueue(page, `./corp/vetting/open/${VETTING_FIXTURE_REVIEWS.askedByOther}`);
    await page.getByRole('button', { name: 'Withdraw' }).click({ timeout: 60_000 });
    await page.getByText('Withdrew the review of Renna Tavik').first().waitFor();
    await page.waitForTimeout(1000);
    await shoot(page, 'request-withdrawn-toast');
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByText('Renna Tavik').waitFor();
  });

  for (const [name, id] of [
    ['request-yours', VETTING_FIXTURE_REVIEWS.waiting],
    ['request-other', VETTING_FIXTURE_REVIEWS.askedByOther],
    ['request-left', VETTING_FIXTURE_REVIEWS.mailed],
  ] as const) {
    test(`${name} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openQueue(page, `./corp/vetting/open/${id}`);
      await page.getByText('Nothing shared yet').waitFor({ timeout: 60_000 });
      if (!BASELINE) await page.getByRole('button', { name: 'Withdraw' }).waitFor();
      await page.waitForTimeout(1200);
      await shoot(page, name, true);
    });
  }
}
