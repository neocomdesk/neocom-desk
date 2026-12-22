import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, STATIONS } from '../world/cast';
import { putRows, setSetting } from '../world/seed';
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
}

async function open(page: Page, options: Options = {}) {
  const {
    language = 'en',
    viewport = DESKTOP,
    fits = true,
    owned = 'some',
    counts = [2, 3],
  } = options;
  await page.setViewportSize(viewport);
  await page.addInitScript((code) => localStorage.setItem('neocom.language', code), language);
  await hideSandboxNoise(page);
  await openWorld(page, './market/appraisal', { warm: false });
  await page.locator('h2 [role="combobox"]').first().waitFor();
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
    ]);
    await setSetting(page, 'appraisalFitPicks', {
      [ARDEN.id]: [
        { id: 'a', name: 'Shield DPS', count: counts[0] },
        { id: 'b', name: 'Logistics', count: counts[1] },
      ],
    });
  }
  await setSetting(page, 'appraisalMinusOwned', {
    enabled: owned !== 'off',
    includeShips: false,
    systems: 'all',
    stationId: STATIONS.jita,
  });
  await page.reload();
  await page.locator('h2 [role="combobox"]').first().click();
  await page.getByRole('option').nth(1).click();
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
  if (overflow > 0) {
    const widest = await page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
        .filter((element) => getComputedStyle(element).position === 'absolute')
        .slice(0, 6)
        .map(
          (element) =>
            `${element.tagName} ${element.className} | ${element.textContent?.slice(0, 40)}`
        )
    );
    console.log(`OVERFLOW ${name} ${overflow}px\n${widest.join('\n')}`);
  }
}

for (const language of LANGUAGES) {
  for (const [size, viewport] of Object.entries({ desktop: DESKTOP, mobile: PHONE })) {
    test(`populated ${language} ${size}`, async ({ page }) => {
      await open(page, { language, viewport });
      await appraise(page);
      await shoot(page, `${language}-${size}`);
    });
  }
}

test('empty selection states', async ({ page }) => {
  await open(page, { fits: false });
  await shoot(page, 'state-empty-desktop');
  await page.setViewportSize(PHONE);
  await shoot(page, 'state-empty-mobile');
});

for (const [size, viewport] of Object.entries({ desktop: DESKTOP, mobile: PHONE })) {
  test(`picked before appraising ${size}`, async ({ page }) => {
    await open(page, { viewport });
    await page.waitForTimeout(1500);
    await shoot(page, `state-picked-${size}`);
  });

  test(`fully covered ${size}`, async ({ page }) => {
    await open(page, { viewport, counts: [0, 1] });
    await appraise(page);
    await shoot(page, `state-counts-${size}`);
  });
}

test('edit after folding on a phone', async ({ page }) => {
  await open(page, { viewport: PHONE });
  await appraise(page);
  await page.locator('button[aria-expanded="false"]').filter({ hasText: 'Edit' }).click();
  await shoot(page, 'state-edit-mobile');
  await page.getByRole('button', { name: /^One more Shield DPS/ }).click();
  await shoot(page, 'state-stale-mobile');
});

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

test('paste at 1024 in German for comparison', async ({ page }) => {
  await open(page, { language: 'de', viewport: { width: 1024, height: 844 } });
  await page.locator('h2 [role="combobox"]').first().click();
  await page.getByRole('option').first().click();
  await page.locator('#market-appraisal-text').fill('Tritanium 1000\nDamage Control II 3');
  await page.getByRole('button', { name: 'Bewerten' }).click();
  await page.waitForTimeout(3500);
  await shoot(page, 'compare-paste-de-1024');
});
