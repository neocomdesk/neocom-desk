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

type State = 'unlinked' | 'corp' | 'personal' | 'both' | 'different';
const STATES: State[] = ['unlinked', 'corp', 'personal', 'both', 'different'];

async function mockDiscord(page: Page, state: State) {
  await page.evaluate(
    async ({ state, before }) => {
      const links = await import('/src/features/discord/discordLinkClient.ts' as string);
      const install = await import('/src/features/corp/discord/discordBackend.ts' as string);
      const alerts = await import('/src/features/discord/discordAlertsClient.ts' as string);
      const servers = [
        { guildId: '1', guildName: 'Halcyon Forge', role: 'corpMember', linkedAt: 1 },
        { guildId: '2', guildName: 'Lonetrek Miners', role: 'guestMiner', linkedAt: 2 },
      ].map((server) => ({ ...server, dmOff: { lateNotice: false, srp: false } }));
      const viaServer = state === 'corp' || state === 'both' || state === 'different';
      const personal = state === 'personal' || state === 'both' || state === 'different';
      links.setDiscordLinkBackend({
        listMine: async () => (viaServer ? servers : []),
        preview: async () => ({ personal: true, discordName: 'arden.k', guildName: '' }),
        link: async () => ({ personal: { delivered: false } }),
        unlink: async () => {},
        setDmOff: async () => {},
      });
      install.setDiscordBackendOverride({
        get: async () => ({ pending: null, install: null }),
      });
      const events = ['industryJobComplete', 'skillQueueEmpty', 'priceZoneEntered'];
      alerts.setDiscordAlertsBackend({
        read: async () => {
          if (before) return { linked: false };
          if (state === 'unlinked') {
            return { recipient: null, accounts: [], events: [], refused: false, stored: false };
          }
          const name = state === 'different' ? 'arden.alt' : 'arden.k';
          return {
            recipient: { name: 'arden.k', personal },
            accounts: viaServer
              ? servers.map(({ guildId }) => ({
                  guildId,
                  name,
                  receives: state !== 'different',
                }))
              : [],
            events,
            refused: false,
            stored: false,
          };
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
  for (const state of STATES) {
    test(`settings discord ${state} ${size}`, async ({ page }) => {
      test.skip(BEFORE && state !== 'corp' && state !== 'unlinked', 'nothing to compare before');
      await open(page, size, './settings/display');
      await visit(page, './settings/display');
      await mockDiscord(page, state);
      await clientNavigate(page, './discord');
      await shot(page, size, BEFORE ? `before-${state}` : `settings-${state}`);
      if (BEFORE || state !== 'both') return;
      await page.getByRole('button', { name: 'Unlink', exact: true }).click();
      await page.getByRole('dialog').waitFor();
      await shot(page, size, 'unlink-confirm', false);
    });
  }
}
