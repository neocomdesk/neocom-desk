import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import type { VettingSettings } from '../../../../src/engine/vetting';
import type { setVettingBackendOverride } from '../../../../src/features/corp/vetting/vettingBackend';
import {
  VETTING_FIXTURE_RED_CONTACTS,
  type createVettingFixture,
  type VETTING_FIXTURE_CONFIGURED,
} from '../../../../src/storybook/vettingFixture';
import { hideSandboxNoise } from '../kit/recorder';
import { ALLIANCE } from '../world/cast';
import { CORS } from '../world/firebaseRoutes';
import { openWorld } from '../world/world';

test.setTimeout(120_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7904-shots';
const BASELINE = process.env.SHOTS_BASELINE === '1';
mkdirSync(OUT, { recursive: true });

const RED = VETTING_FIXTURE_RED_CONTACTS;
const MANY = Array.from({ length: 120 }, (_, index) => ({
  id: 98600000 + index,
  name: `Sable Company ${index + 1}`,
  category: 'corporation' as const,
  standing: -5,
}));
const CORP_CONTACTS = RED.slice(0, 4);
const ALLIANCE_CONTACTS = RED.slice(2);

interface Variant {
  settings?: Partial<VettingSettings>;
  contacts?: 'some' | 'none' | 'failed' | 'many';
}

async function openWithFixture(page: Page, settings: Partial<VettingSettings>) {
  await page.evaluate(async (settings) => {
    const urls = {
      backend: '/src/features/corp/vetting/vettingBackend.ts',
      fixture: '/src/storybook/vettingFixture.ts',
    };
    const backend = (await import(urls.backend)) as {
      setVettingBackendOverride: typeof setVettingBackendOverride;
    };
    const fixture = (await import(urls.fixture)) as {
      createVettingFixture: typeof createVettingFixture;
      VETTING_FIXTURE_CONFIGURED: typeof VETTING_FIXTURE_CONFIGURED;
    };
    backend.setVettingBackendOverride(
      fixture.createVettingFixture({
        settings: { ...fixture.VETTING_FIXTURE_CONFIGURED, ...settings },
      })
    );
    window.history.pushState(null, '', '/corp/vetting/settings/watchlist');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, settings);
}

async function installContacts(page: Page, contacts: NonNullable<Variant['contacts']>) {
  const json = (body: unknown, status = 200) => ({
    status,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  const rows = (list: readonly (typeof RED)[number][]) =>
    contacts === 'none'
      ? []
      : list.map(({ id, category, standing }) => ({
          contact_id: id,
          contact_type: category,
          standing,
        }));
  await page.route(/esi\.evetech\.net\/.*(corporations|alliances)\/\d+\/contacts/, (route) => {
    if (contacts === 'failed') return route.fulfill(json({ error: 'down' }, 500));
    const list = route.request().url().includes(`/alliances/${ALLIANCE.id}/`)
      ? ALLIANCE_CONTACTS
      : contacts === 'many'
        ? [...CORP_CONTACTS, ...MANY]
        : CORP_CONTACTS;
    return route.fulfill(json(rows(list)));
  });
  await page.route('https://esi.evetech.net/**/universe/names**', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const ids = route.request().postDataJSON() as number[];
    const known = [...RED, ...MANY].filter((entry) => ids.includes(entry.id));
    if (known.length === 0) return route.fallback();
    await route.fulfill(
      json(known.map((entry) => ({ id: entry.id, name: entry.name, category: entry.category })))
    );
  });
}

async function openWatchlist(page: Page, { settings, contacts = 'some' }: Variant = {}) {
  page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
  await hideSandboxNoise(page);
  await openWorld(page, './settings', {
    warm: false,
    before: (target) => installContacts(target, contacts),
  });
  await openWithFixture(page, settings ?? {});
  await page
    .getByLabel('Name of a character, corporation or alliance')
    .waitFor({ timeout: 25_000 });
}

const almostFull = Array.from({ length: 197 }, (_, index) => ({
  id: 98500000 + index,
  name: `Ashen Company ${index + 1}`,
  category: 'corporation' as const,
}));

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const) {
  const shoot = async (page: Page, name: string) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${OUT}/${name}-${width}.png`, scale: 'css' });
  };
  const opener = (page: Page) => page.getByRole('button', { name: 'Add from contacts' });
  const openPicker = async (page: Page) => {
    await opener(page).scrollIntoViewIfNeeded();
    await opener(page).click();
    return page.getByRole('dialog', { name: 'Add from contacts' });
  };

  test(`watchlist ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openWatchlist(page);
    await page
      .getByLabel('Name of a character, corporation or alliance')
      .evaluate((field) => field.scrollIntoView({ block: 'center' }));
    await shoot(page, 'watchlist');
    if (BASELINE) return;
    const picker = await openPicker(page);
    await picker.getByText('Osric Tane').waitFor();
    await shoot(page, 'picker');
    await picker.getByRole('checkbox', { name: /Osric Tane/ }).click();
    await picker.getByRole('checkbox', { name: /Cinder Vow.*Corporation/ }).click();
    await shoot(page, 'picker-picked');
    await picker.getByRole('button', { name: 'Add 2' }).click();
    await picker.waitFor({ state: 'hidden' });
    await shoot(page, 'added');
  });

  test(`watchlist over the cap ${width}`, async ({ page }) => {
    test.skip(BASELINE);
    await page.setViewportSize({ width, height });
    await openWatchlist(page, { settings: { watchlist: almostFull } });
    const picker = await openPicker(page);
    await picker.getByRole('button', { name: 'Select all' }).click();
    await shoot(page, 'over-cap-picked');
    await picker.getByRole('button', { name: 'Add 3' }).click();
    await picker.waitFor({ state: 'hidden' });
    await shoot(page, 'over-cap-added');
  });

  for (const contacts of ['none', 'failed', 'many'] as const) {
    test(`picker ${contacts} ${width}`, async ({ page }) => {
      test.skip(BASELINE);
      await page.setViewportSize({ width, height });
      await openWatchlist(page, { contacts });
      await openPicker(page);
      await page.waitForTimeout(contacts === 'failed' ? 5000 : 500);
      await shoot(page, `picker-${contacts}`);
    });
  }
}
