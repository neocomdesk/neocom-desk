import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { CALLABLE_ACTIONS } from '../../../../functions/src/callableManifest';
import {
  createVettingFixture,
  VETTING_FIXTURE_CORPORATION,
  VETTING_FIXTURE_LEAVERS,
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

const NEW_CORPS = new Map<number, string>(
  VETTING_FIXTURE_LEAVERS.map(({ corporation }) => [corporation.id, corporation.name])
);
const LEFT = new Map<number, number>(
  VETTING_FIXTURE_LEAVERS.map(({ characterId, corporation }) => [characterId, corporation.id])
);
const LONG = {
  pilot: 'Maximiliana Featherstonehaugh Vandersloot',
  corporation: 'The Honourable Brotherhood of Interstellar Hauliers',
};

interface Variant {
  refuse?: boolean;
  long?: boolean;
}

const asWorld = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value ?? {})
      .replaceAll(String(SAMPLE_ACTIVE_CHARACTER.characterId), String(ARDEN.id))
      .replaceAll(SAMPLE_ACTIVE_CHARACTER.name, ARDEN.name)
      .replaceAll(String(VETTING_FIXTURE_CORPORATION.corporationId), String(CORPORATION.id))
      .replaceAll(VETTING_FIXTURE_CORPORATION.name, CORPORATION.name)
  );

async function installVettingFixture(page: Page, { refuse, long }: Variant): Promise<void> {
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
    if (refuse && action === 'withdrawVettingRequestCallable') {
      return route.fulfill({
        status: 400,
        headers: CORS,
        contentType: 'application/json',
        body: JSON.stringify({
          error: {
            status: 'FAILED_PRECONDITION',
            message: 'This review is not waiting for the member',
            details: { reason: 'not-requested' },
          },
        }),
      });
    }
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
      body: long
        ? JSON.stringify({ result: asWorld(result) })
            .replaceAll('Renna Tavik', LONG.pilot)
            .replaceAll('Dorn Kessel', LONG.pilot)
        : JSON.stringify({ result: asWorld(result) }),
    });
  });
}

async function installLeavers(page: Page, { long }: Variant): Promise<void> {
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
    if (!ids.some((id) => NEW_CORPS.has(id))) return route.fallback();
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify(
        ids
          .filter((id) => NEW_CORPS.has(id))
          .map((id) => ({
            id,
            name: long ? LONG.corporation : NEW_CORPS.get(id),
            category: 'corporation',
          }))
      ),
    });
  });
}

async function openQueue(
  page: Page,
  path = './corp/vetting/open',
  variant: Variant = {}
): Promise<void> {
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
      await installVettingFixture(target, variant);
      await installLeavers(target, variant);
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
    await page.getByText('Withdrew the request to Dorn Kessel').first().waitFor();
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

  test(`refused ${width}`, async ({ page }) => {
    test.skip(BASELINE);
    await page.setViewportSize({ width, height });
    await openQueue(page, undefined, { refuse: true });
    await page.getByRole('button', { name: /^Withdraw/ }).click({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Close' }).last().click();
    await page
      .getByText(/was not withdrawn/)
      .first()
      .waitFor();
    await page.getByText('Dorn Kessel').first().waitFor();
    await page.waitForTimeout(600);
    await shoot(page, 'refused');
  });

  test(`long names ${width}`, async ({ page }) => {
    test.skip(BASELINE);
    await page.setViewportSize({ width, height: width < 768 ? 1500 : height });
    await openQueue(page, undefined, { long: true });
    await page.getByText(LONG.corporation).first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1000);
    await shoot(page, 'long-names');
    await page.getByText(LONG.pilot).first().click();
    await page.getByText(/^Nothing shared/).waitFor();
    await page.waitForTimeout(1000);
    await shoot(page, 'long-names-request');
    await page.getByRole('button', { name: 'Withdraw' }).click();
    await page
      .getByText(/^Withdrew the request/)
      .first()
      .waitFor();
    await page.waitForTimeout(600);
    await shoot(page, 'long-names-toast');
  });

  test(`withdraw from the request page ${width}`, async ({ page }) => {
    test.skip(BASELINE);
    await page.setViewportSize({ width, height });
    await openQueue(page, `./corp/vetting/open/${VETTING_FIXTURE_REVIEWS.askedByOther}`);
    await page.getByRole('button', { name: 'Withdraw' }).click({ timeout: 60_000 });
    await page.getByText('Withdrew the request to Renna Tavik').first().waitFor();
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
      await page.getByText(/^Nothing shared/).waitFor({ timeout: 60_000 });
      if (!BASELINE) await page.getByRole('button', { name: 'Withdraw' }).waitFor();
      await page.waitForTimeout(1200);
      await shoot(page, name, true);
    });
  }
}
