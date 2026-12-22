import { test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t5747-shots';
mkdirSync(OUT, { recursive: true });
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };
const LOCALES = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'ru', 'zh'];

type State = 'off' | 'on' | 'deferred';

const prefs = (state: State) => ({
  masterEnabled: true,
  perCharacter: {},
  ...(state === 'off' ? {} : { dailyDigest: { enabled: true, hour: 8, events: [...DIGEST] } }),
  ...(state === 'deferred'
    ? {
        quietTime: {
          enabled: true,
          start: '22:00',
          end: '09:00',
          allowAttacks: false,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      }
    : {}),
});
const DIGEST = ['industryJobComplete', 'planetaryExtractionDone'];

async function shoot(
  page: Page,
  locale: string,
  state: State,
  viewport: typeof DESKTOP,
  name: string
) {
  const messages = JSON.parse(readFileSync(`src/i18n/locales/${locale}.json`, 'utf8')).settings
    .notifications;
  await page.setViewportSize(viewport);
  await page.addInitScript((value) => localStorage.setItem('neocom.language', value), locale);
  await setSetting(page, 'notificationPreferences', prefs(state));
  await setSetting(page, 'notifications.dailyDigestSupported', true);
  await page.goto('./settings/notifications');
  if (viewport.width < 768) {
    await page.getByRole('button', { name: messages.reach.title }).click();
  }
  const title = page.getByText(messages.dailyDigest.label, { exact: true }).first();
  await title.waitFor();
  await title.evaluate((el) => el.closest('li')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

test('daily summary states and locales', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
  });
  await hideSandboxNoise(page);
  await openWorld(page, './overview', { warm: false });
  for (const locale of LOCALES) {
    await shoot(page, locale, 'on', DESKTOP, `${locale}-desktop-on`);
    await shoot(page, locale, 'on', PHONE, `${locale}-phone-on`);
  }
  for (const state of ['off', 'deferred'] as const) {
    await shoot(page, 'en', state, DESKTOP, `en-desktop-${state}`);
    await shoot(page, 'en', state, PHONE, `en-phone-${state}`);
  }
  for (const locale of ['de', 'ja', 'ru']) {
    await shoot(page, locale, 'on', { width: 320, height: 700 }, `${locale}-320-on`);
    await shoot(page, locale, 'on', { width: 1024, height: 800 }, `${locale}-1024-on`);
  }
});
