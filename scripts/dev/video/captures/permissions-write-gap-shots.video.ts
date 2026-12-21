import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ALL_SCOPES } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/permissions-write-gap-shots';
mkdirSync(OUT, { recursive: true });

for (const [name, width, height, scopes] of [
  ['desktop', 1440, 1400, ALL_SCOPES],
  ['mobile', 390, 844, ALL_SCOPES.filter((scope) => scope !== 'esi-mail.send_mail.v1')],
] as const) {
  test(`permissions write gap: ${name}`, async ({ page }) => {
    await hideSandboxNoise(page);
    await page.setViewportSize({ width, height });
    await openWorld(page, './settings/permissions', { scopes: [...scopes] });
    const heading = page.getByRole('heading', { name: 'Write to EVE' });
    await heading.waitFor({ timeout: 40_000 });
    await page.waitForTimeout(1_000);
    await heading.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `${OUT}/permissions-write-gap-${name}.png`,
      fullPage: width >= 600,
    });
  });
}
