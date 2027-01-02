import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { MIRA, ARDEN } from '../world/cast';
import { emulatorPorts } from '../world/firebase';
import { installEmulatorPorts, installMint, CORS } from '../world/firebaseRoutes';
import { openWorld, type WorldOptions } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8049-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;
type Size = keyof typeof SIZES;

async function open(page: Page, size: Size, path: string, options: WorldOptions = {}) {
  await page.setViewportSize(SIZES[size]);
  await hideSandboxNoise(page);
  const ports = emulatorPorts(process.env);
  await page.request.delete(
    `http://127.0.0.1:${ports.firestore}/emulator/v1/projects/demo-neocom-desk/databases/(default)/documents`
  );
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await openWorld(page, path, {
    warm: false,
    ...options,
    before: async (p) => {
      await p.route(/^http:\/\/(127\.0\.0\.1|localhost):5001\//, (route) =>
        route.fulfill({ status: 404, headers: CORS, body: '{}' })
      );
      await installEmulatorPorts(p, ports);
      await installMint(p, { [ARDEN.id]: ARDEN.ownerHash, [MIRA.id]: MIRA.ownerHash });
      await options.before?.(p);
    },
  });
}

async function visit(page: Page, path: string) {
  await page.goto(path);
  await page.locator('[data-settings-section]').waitFor();
}

async function shot(page: Page, size: Size, name: string, whole = true) {
  await page.waitForTimeout(1800);
  if (whole) {
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewportSize({
      width: SIZES[size].width,
      height: Math.max(height, SIZES[size].height),
    });
    await page.waitForTimeout(400);
  }
  await page.screenshot({ path: `${OUT}/${name}-${size}.png`, scale: 'css' });
  await page.setViewportSize(SIZES[size]);
}

async function clientNavigate(page: Page, path: string) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await page.locator('[data-settings-section]').waitFor();
}

const BEFORE = process.env.VIDEO_STAGE === 'before';

type State = 'unlinked' | 'linked' | 'refused';

async function mockDiscord(page: Page, state: State) {
  await page.evaluate(
    async ({ state, before }) => {
      const links = await import('/src/features/discord/discordLinkClient.ts' as string);
      const install = await import('/src/features/corp/discord/discordBackend.ts' as string);
      links.setDiscordLinkBackend({
        listMine: async () => [],
        preview: async () => ({ personal: true, discordName: 'arden.k', guildName: '' }),
        link: async () => ({ personal: { delivered: state !== 'refused' } }),
      });
      install.setDiscordBackendOverride({
        get: async () => ({ pending: null, install: null }),
      });
      if (before) return;
      const alerts = await import('/src/features/discord/discordAlertsClient.ts' as string);
      alerts.setDiscordAlertsBackend({
        read: async () =>
          state === 'unlinked'
            ? { linked: false }
            : {
                linked: true,
                discordName: 'arden.k',
                events: ['industryJobComplete', 'skillQueueEmpty', 'priceZoneEntered'],
                refused: state === 'refused',
              },
        save: async () => {},
        test: async () => ({ delivered: true }),
        unlink: async () => {},
      });
    },
    { state, before: BEFORE }
  );
}

for (const size of ['desktop', 'mobile'] as const) {
  for (const state of ['unlinked', 'linked', 'refused'] as const) {
    test(`settings discord ${state} ${size}`, async ({ page }) => {
      test.skip(BEFORE && state !== 'unlinked', 'nothing to compare before');
      await open(page, size, './settings/display');
      await visit(page, './settings/display');
      await mockDiscord(page, state);
      await clientNavigate(page, './discord');
      await shot(page, size, BEFORE ? 'settings-before' : `settings-${state}`);
    });
  }

  test(`link page ${size}`, async ({ page }) => {
    test.skip(BEFORE, 'new state');
    await open(page, size, './settings/display');
    await visit(page, './settings/display');
    await mockDiscord(page, 'refused');
    await page.evaluate(() => {
      window.history.pushState({}, '', './../discord/link/tok');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByRole('radio', { name: 'Arden Kessil' }).waitFor();
    await shot(page, size, 'link-confirm');
    await page.getByRole('button', { name: 'Link', exact: true }).click();
    await page.getByRole('link', { name: 'Send a test in Settings' }).waitFor();
    await shot(page, size, 'link-done-refused');
  });
}
