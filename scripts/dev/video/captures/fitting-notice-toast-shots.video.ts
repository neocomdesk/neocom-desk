import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(110_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/fitting-notice-toast-shots';
mkdirSync(OUT, { recursive: true });

const FIT = [
  '[Gila, Notice test]',
  'Drone Damage Amplifier II',
  '',
  'Large Shield Extender II',
  '',
  'Rapid Light Missile Launcher II, Scourge Fury Light Missile',
  'Rapid Light Missile Launcher II, Scourge Fury Light Missile',
].join('\n');

for (const [suffix, size] of [
  ['desktop', { width: 1440, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  test(`fitting notices (${suffix})`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize(size);
    await hideSandboxNoise(page);
    await openWorld(page, './ships/fittings', { warm: false });
    await page
      .getByRole('button', { name: 'Import', exact: true })
      .first()
      .click({ timeout: 60_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Link or text').fill(FIT);
    await dialog.getByRole('button', { name: 'Load', exact: true }).click();
    const launcher =
      suffix === 'mobile'
        ? page.getByText('Rapid Light Missile Launcher II').first()
        : page.getByRole('button', { name: /^High slots 1:/ });
    await launcher.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    const title = page.getByRole('heading', { level: 1, name: 'Notice test' });
    const top = async () =>
      Math.round((await launcher.boundingBox())!.y - (await title.boundingBox())!.y);
    const tops = [await top()];
    const shot = async (name: string) => {
      await page.waitForTimeout(400);
      tops.push(await top());
      await page.screenshot({ path: `${OUT}/${name}-${suffix}.png`, scale: 'css' });
    };

    if (suffix === 'mobile')
      await page
        .getByRole('button', { name: 'More actions for Rapid Light Missile Launcher II' })
        .first()
        .click();
    else await launcher.click({ button: 'right' });
    await page.getByRole('menuitem', { name: /into all compatible$/ }).click();
    await expect(page.getByText(/already holds it/).first()).toBeAttached();
    await shot('charge');
    await page.getByRole('button', { name: 'Fitting actions' }).click();
    await page.getByRole('menuitem', { name: 'Copy stats' }).click();
    await expect(page.getByText('Stats copied').first()).toBeAttached();
    await shot('copy-stats');
    console.log(
      suffix,
      'editor top below the title: before, charge, copy stats =',
      tops.join(', ')
    );
  });
}
