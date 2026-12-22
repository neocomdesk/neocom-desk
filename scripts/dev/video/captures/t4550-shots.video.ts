import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, STATIONS } from '../world/cast';
import { ALL_SCOPES, putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(120_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t4550-shots';
mkdirSync(OUT, { recursive: true });
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const LANGUAGES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];

interface Options {
  language?: string;
  viewport?: { width: number; height: number };
  fits?: boolean;
  owned?: 'some' | 'off';
  counts?: [number, number];
  picks?: { id: string; name: string; count: number }[];
  includeShips?: boolean;
  scopes?: readonly string[];
  unpricedTypeId?: number;
  assetsFail?: boolean;
  stay?: 'paste';
}

async function open(page: Page, options: Options = {}) {
  const {
    language = 'en',
    viewport = DESKTOP,
    fits = true,
    owned = 'some',
    counts = [2, 3],
    includeShips = false,
    scopes,
    unpricedTypeId,
    assetsFail = false,
  } = options;
  await page.setViewportSize(viewport);
  await page.addInitScript((code) => localStorage.setItem('neocom.language', code), language);
  await hideSandboxNoise(page);
  await openWorld(page, './market/appraisal', {
    warm: false,
    ...(scopes ? { scopes } : {}),
  });
  if (assetsFail) {
    await page.route(/\/characters\/\d+\/assets/, (route) =>
      route.fulfill({
        status: 403,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: '{"error":"unavailable"}',
      })
    );
  }
  if (unpricedTypeId !== undefined) {
    const none = {
      weightedAverage: '0',
      max: '0',
      min: '0',
      stddev: '0',
      median: '0',
      volume: '0',
      orderCount: '0',
      percentile: '0',
    };
    await page.route('https://market.fuzzwork.co.uk/**', (route) => {
      const types = new URL(route.request().url()).searchParams.get('types') ?? '';
      const entry = (typeId: string) =>
        Number(typeId) === unpricedTypeId
          ? { buy: none, sell: none }
          : {
              buy: { ...none, max: '90', volume: '10', orderCount: '5' },
              sell: { ...none, min: '100', volume: '10', orderCount: '5' },
            };
      return route.fulfill({
        status: 200,
        headers: { 'access-control-allow-origin': '*' },
        contentType: 'application/json',
        body: JSON.stringify(Object.fromEntries(types.split(',').map((id) => [id, entry(id)]))),
      });
    });
    await page.route(/\/markets\/\d+\/orders/, (route) => route.abort());
  }
  await page.locator('#market-appraisal-text').waitFor();
  const picks = options.picks ?? [
    { id: 'a', name: 'Shield DPS', count: counts[0] },
    { id: 'b', name: 'Logistics', count: counts[1] },
  ];
  if (fits) {
    const codes = await page.evaluate(async () => {
      const share = await import('/src/engine/fittings/fittingShare.ts' as string);
      const mapper = await import('/src/engine/fittings/shareMapper.ts' as string);
      const fit = (shipTypeId: number, modules: [string, number, number?][], drones = 0) => ({
        name: 'x',
        shipTypeId,
        modules: modules.map(([slot, typeId, chargeTypeId], slotIndex) => ({
          slot,
          slotIndex,
          typeId,
          state: 'online',
          ...(chargeTypeId ? { chargeTypeId } : {}),
        })),
        drones: drones ? [{ typeId: 2456, quantity: drones, state: 'active' }] : [],
        cargo: [],
      });
      const encode = async (value: unknown) =>
        (await share.encodeFittingShare(mapper.fittingToShareInput(value))).payload as string;
      return [
        await encode(
          fit(
            621,
            [
              ['high', 2410, 209],
              ['high', 2410, 209],
              ['high', 2410, 209],
              ['medium', 3841],
              ['medium', 3841],
              ['low', 2048],
              ['low', 22291],
            ],
            2
          )
        ),
        await encode(
          fit(620, [
            ['medium', 3841],
            ['low', 2048],
          ])
        ),
        await encode(fit(24698, [['low', 2048]])),
      ];
    });
    const record = (id: string, name: string, code: string) => ({
      id,
      characterId: ARDEN.id,
      name,
      code,
      updatedAt: 1,
    });
    await putRows(page, 'fittings', [
      record('a', 'Shield DPS', codes[0]!),
      record('b', 'Logistics, long-range fleet doctrine with a very long name', codes[1]!),
      record('c', 'Drake brick', codes[2]!),
    ]);
    await setSetting(page, 'appraisalFitPicks', {
      [ARDEN.id]: picks.map((pick, index) =>
        index === 0 ? { ...pick, count: pick.count - 1 } : pick
      ),
    });
    await setSetting(page, 'appraisalRecent', [
      { text: 'Tritanium 5000\nPyerite 2000\nMexallon 800', savedAt: Date.now() - 3_600_000 },
      { text: 'Damage Control II 4', savedAt: Date.now() - 86_400_000 },
    ]);
  }
  await setSetting(page, 'appraisalMinusOwned', {
    enabled: owned !== 'off',
    includeShips,
    systems: 'all',
    stationId: STATIONS.jita,
  });
  await page.reload();
  await page.locator('#market-appraisal-text').waitFor();
  if (fits && options.stay !== 'paste') {
    await openMenu(page);
    await page
      .locator('[role="dialog"] li button')
      .filter({ hasText: picks[0]!.id === 'c' ? 'Drake brick' : 'Shield DPS' })
      .click();
  }
}

async function openMenu(page: Page) {
  await page.locator('section header button[aria-haspopup="dialog"]').first().click();
  const dialog = page.locator('[role="dialog"]');
  await dialog.waitFor();
  await dialog.locator('[role="group"] button').nth(1).click();
}

async function appraise(page: Page) {
  const button = page.locator('button.bg-accent, button[class*="accent"]').last();
  const named = page
    .locator('section')
    .first()
    .locator('button[aria-busy], button')
    .filter({
      hasText: /Appraise|Bewerten|Tasar|Évaluer|鑑定|감정|Оценить|估价/,
    });
  await page.waitForTimeout(1500);
  await ((await named.count()) > 0 ? named.first() : button).click();
  await page.waitForTimeout(3500);
}

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css', fullPage: true });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth
  );
  if (overflow > 0) console.log(`OVERFLOW ${name} ${overflow}px`);
}

const DEVICES = [
  { size: 'desktop', viewport: DESKTOP, touch: false },
  { size: 'mobile', viewport: PHONE, touch: true },
] as const;

const toBuy = (page: Page) => page.getByText('To buy', { exact: true });

async function tabTo(page: Page, target: Locator) {
  for (let step = 0; step < 150; step += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('not reachable by keyboard');
}

async function pickByArrows(page: Page, item: Locator) {
  await expect(item).toBeVisible();
  for (let step = 0; step < 20; step += 1) {
    if (await item.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press('ArrowDown');
  }
  await expect(item).toBeFocused();
  await page.keyboard.press('Enter');
}

for (const { size, viewport, touch } of DEVICES) {
  test.describe(size, () => {
    test.use(touch ? { hasTouch: true, isMobile: true } : {});

    for (const language of LANGUAGES) {
      test(`populated ${language} ${size}`, async ({ page }) => {
        await open(page, { language, viewport });
        if (touch) {
          expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
        }
        await appraise(page);
        await shoot(page, `${language}-${size}`);
      });
    }

    test(`picked ${size}`, async ({ page }) => {
      await open(page, { viewport });
      await page.waitForTimeout(1500);
      await shoot(page, `state-picked-${size}`);
    });

    test(`covered ${size}`, async ({ page }) => {
      await open(page, {
        viewport,
        includeShips: true,
        picks: [{ id: 'c', name: 'Drake brick', count: 1 }],
      });
      await appraise(page);
      await expect(page.getByText('Nothing to buy')).toBeVisible();
      await shoot(page, `state-covered-${size}`);
    });

    test(`partial ${size}`, async ({ page }) => {
      await open(page, { viewport, owned: 'off', unpricedTypeId: 2456 });
      await appraise(page);
      await expect(page.getByText(/no price/i).first()).toBeVisible();
      await shoot(page, `state-partial-${size}`);
    });

    test(`invalid and deleted ${size}`, async ({ page }) => {
      await open(page, {
        viewport,
        picks: [
          { id: 'a', name: 'Shield DPS', count: 2 },
          { id: 'gone', name: 'Old brawler', count: 1 },
        ],
      });
      await page.getByRole('textbox', { name: 'Hulls of Shield DPS' }).fill('-1');
      await shoot(page, `state-invalid-${size}`);
    });

    test(`assets failed ${size}`, async ({ page }) => {
      await open(page, { viewport, assetsFail: true });
      await appraise(page);
      await expect(page.getByRole('button', { name: 'Show the full list' })).toBeVisible();
      await shoot(page, `state-assets-failed-${size}`);
    });

    test(`no asset permission ${size}`, async ({ page }) => {
      await open(page, {
        viewport,
        scopes: ALL_SCOPES.filter((scope) => !scope.includes('read_assets')),
      });
      await appraise(page);
      await expect(page.getByRole('button', { name: 'Show the full list' })).toBeVisible();
      await shoot(page, `state-no-permission-${size}`);
    });

    test(`flow ${size}`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await open(page, { viewport });
      const activate = async (target: Locator) => {
        if (touch) return target.tap();
        await tabTo(page, target);
        await page.keyboard.press('Enter');
      };
      await page.waitForTimeout(1500);
      await activate(page.getByRole('button', { name: 'Appraise', exact: true }));
      await expect(toBuy(page)).toBeVisible({ timeout: 20_000 });
      if (touch) {
        await page.locator('button[aria-expanded="false"]').filter({ hasText: 'Edit' }).tap();
      }
      const count = page.getByRole('textbox', { name: 'Hulls of Shield DPS' });
      await expect(count).toHaveValue('2');
      if (touch) await expect(count).toBeFocused();
      await activate(page.getByRole('button', { name: 'One more Shield DPS' }));
      await expect(count).toHaveValue('3');
      await expect(toBuy(page)).toHaveCount(0);
      await activate(page.getByRole('button', { name: 'Appraise', exact: true }));
      await expect(toBuy(page)).toBeVisible({ timeout: 20_000 });
      await activate(page.getByRole('button', { name: 'Appraisal actions' }));
      const multibuy = page.getByRole('menuitem', { name: /Multibuy/ });
      if (touch) await multibuy.tap();
      else await pickByArrows(page, multibuy);
      await expect(page.getByText(/Multibuy copied/).first()).toBeVisible();
      await shoot(page, `state-copied-${size}`);
      console.log(
        `CLIPBOARD ${size}\n${await page.evaluate(() => navigator.clipboard.readText())}`
      );
    });
  });
}

test('stale after editing on a phone', async ({ page }) => {
  await open(page, { viewport: PHONE });
  await appraise(page);
  await page.locator('button[aria-expanded="false"]').filter({ hasText: 'Edit' }).click();
  await shoot(page, 'state-edit-mobile');
  await page.getByRole('button', { name: /^One more Shield DPS/ }).click();
  await shoot(page, 'state-stale-mobile');
});

for (const { size, viewport } of DEVICES) {
  test(`menu ${size}`, async ({ page }) => {
    await open(page, { viewport, stay: 'paste' });
    await shoot(page, `menu-closed-${size}`);
    await openMenu(page);
    await shoot(page, `menu-fittings-${size}`);
    await page.getByRole('searchbox', { name: 'Search saved Fittings' }).fill('battlecruiser');
    await shoot(page, `menu-search-${size}`);
    await page.locator('[role="dialog"] [role="group"] button').first().click();
    await shoot(page, `menu-recent-${size}`);
  });
}

for (const [language, width] of [
  ['de', 320],
  ['ru', 320],
  ['ja', 320],
  ['de', 1024],
  ['ru', 1024],
] as const) {
  test(`narrow ${language} ${width}`, async ({ page }) => {
    await open(page, { language, viewport: { width, height: 844 } });
    await appraise(page);
    await shoot(page, `width-${language}-${width}`);
  });
}
