import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { BASE_PRICE } from '../world/catalog';
import { openWorld } from '../world/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/improve-budget-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { viewport: { width: 1440, height: 900 }, hasTouch: false },
  mobile: { viewport: { width: 390, height: 844 }, hasTouch: true },
};

const FIT = `[Vexor, Budget Vexor]
Damage Control II
Medium Armor Repairer II
Drone Damage Amplifier I
Drone Damage Amplifier I
Multispectrum Energized Membrane I

50MN Microwarpdrive I
Medium Capacitor Booster I
Stasis Webifier I
Warp Scrambler I

Heavy Electron Blaster I
Heavy Electron Blaster I
Heavy Electron Blaster I
Heavy Electron Blaster I


Hammerhead I x5
`;

const TYPES = JSON.parse(
  readFileSync(new URL('../../../../public/data/types.json', import.meta.url), 'utf8')
) as Record<string, { name: string }>;
const FIT_PRICES: [RegExp, number][] = [
  [/^Vexor$/, 14_000_000],
  [/^Damage Control II$/, 1_200_000],
  [/^Medium Armor Repairer II$/, 1_400_000],
  [/^Drone Damage Amplifier I$/, 900_000],
  [/^Drone Damage Amplifier II$/, 1_900_000],
  [/^(Federation|Imperial) Navy Drone Damage Amplifier$/, 140_000_000],
  [/^Hammerhead I$/, 250_000],
  [/^Hammerhead II$/, 900_000],
];
for (const [typeId, { name }] of Object.entries(TYPES)) {
  const price = FIT_PRICES.find(([pattern]) => pattern.test(name))?.[1];
  if (price !== undefined) BASE_PRICE[Number(typeId)] = price;
}

async function shoot(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

for (const [size, options] of Object.entries(SIZES)) {
  test(`improve budget, ${size}`, async ({ browser }) => {
    const context = await browser.newContext({
      ...options,
      colorScheme: 'dark',
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();
    await hideSandboxNoise(page);
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await openWorld(page, './ships/fittings', { warm: false });
    await page
      .getByRole('button', { name: 'Import', exact: true })
      .first()
      .click({ timeout: 60_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog.getByRole('button', { name: 'Load', exact: true }).click();
    await page
      .getByRole('heading', { level: 1, name: 'Budget Vexor' })
      .waitFor({ timeout: 30_000 });
    await page.waitForTimeout(3000);
    const direct = page.getByRole('button', { name: 'Improve', exact: true });
    await shoot(page, `${size}-fit`);
    if (size === 'mobile') {
      await page.getByRole('button', { name: 'Fitting actions' }).click();
      await page.getByRole('menuitem', { name: 'Improve Fit' }).click();
    } else await direct.first().click();
    const toggle = page.getByRole('button', { name: /^Search settings/ });
    await toggle.waitFor({ timeout: 60_000 });
    await page
      .getByText(/No downside|Trade-offs|Nothing|No variation/i)
      .first()
      .waitFor({ timeout: 40_000 });
    await shoot(page, `${size}-results`);
    await toggle.click();
    const field = page.getByLabel('Total budget (ISK)');
    await field.scrollIntoViewIfNeeded();
    await shoot(page, `${size}-suggested`);
    await field.fill('');
    await shoot(page, `${size}-cleared`);
    await field.fill('300m');
    await shoot(page, `${size}-typed`);
    await context.close();
  });
}
