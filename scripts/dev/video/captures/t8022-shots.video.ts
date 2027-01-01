import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { MIRA, ARDEN } from '../world/cast';
import { emulatorPorts } from '../world/firebase';
import { installEmulatorPorts, installMint, CORS } from '../world/firebaseRoutes';
import { openWorld, type WorldOptions } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8022-shots';
mkdirSync(OUT, { recursive: true });

const SIZES = {
  desktop: { width: 1440, height: 960 },
  mobile: { width: 390, height: 844 },
} as const;
type Size = keyof typeof SIZES;

const SECTIONS = [
  'display',
  'notifications',
  'industry',
  'pi',
  'market',
  'miningTax',
  'fleets',
  'travel',
  'corporation',
  'permissions',
  'sync',
  'backup',
  'app',
];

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

async function mockDiscord(page: Page, connected: boolean) {
  await page.evaluate(
    async ({ connected, day }) => {
      const linkPath = '/src/features/discord/discordLinkClient.ts';
      const installPath = '/src/features/corp/discord/discordBackend.ts';
      const links = await import(linkPath);
      const install = await import(installPath);
      links.setDiscordLinkBackend({
        listMine: async () => [
          {
            guildId: '1',
            guildName: 'Halcyon Forge',
            role: 'corpMember',
            linkedAt: Date.now() - 12 * day,
            dmOff: { lateNotice: false, srp: true },
          },
        ],
      });
      install.setDiscordBackendOverride({
        get: async () => ({
          pending: null,
          install: connected
            ? {
                guildId: '1',
                applicationId: '2',
                corporationId: 98000001,
                channels: { officer: 'c1', structures: 'c2', pops: 'c3' },
                roles: { corpMember: 'r1' },
                features: { vettingInvite: true, popOre: false },
                startedBy: { characterId: 90000001, name: 'Arden Kessil' },
                guildName: 'Halcyon Forge',
                connectedByDiscordUserId: '3',
                connectedAt: Date.now() - 30 * day,
                updatedAt: Date.now() - 2 * day,
              }
            : null,
        }),
        guild: async () => ({
          channels: [
            { id: 'c1', name: 'officers' },
            { id: 'c2', name: 'structure-alerts' },
            { id: 'c3', name: 'moon-pops' },
          ],
          roles: [{ id: 'r1', name: 'Corp Member' }],
        }),
      });
    },
    { connected, day: DAY_MS }
  );
}

async function openSpRow(page: Page) {
  const row = page.getByRole('button', { name: 'SP extraction ready', exact: true });
  const topic = page.getByRole('button', { name: /^Skills/ }).first();
  await topic.or(row).first().waitFor();
  if (!(await row.isVisible())) await topic.click();
  await page.getByRole('checkbox', { name: 'SP extraction monitoring' }).waitFor();
  await centreSpRow(page);
}

async function centreSpRow(page: Page) {
  await page
    .getByRole('checkbox', { name: 'SP extraction monitoring' })
    .evaluate((el) => el.scrollIntoView({ block: 'center' }));
}

for (const size of ['desktop', 'mobile'] as const) {
  test(`every section ${size}`, async ({ page }) => {
    await open(page, size, './settings/display');
    for (const section of SECTIONS) {
      await visit(page, `./settings/${section}`);
      await shot(page, size, `section-${section}`);
    }
  });

  test(`activity log ${size}`, async ({ page }) => {
    await open(page, size, './');
    await page.waitForTimeout(4000);
    await clientNavigate(page, './settings/activity');
    const dismiss = page.getByRole('button', { name: 'Dismiss', exact: true });
    if (await dismiss.isVisible()) await dismiss.click();
    await shot(page, size, 'section-activity');
  });

  test(`phone index ${size}`, async ({ page }) => {
    test.skip(size === 'desktop', 'bare /settings redirects to Display from md up');
    await open(page, size, './settings');
    await page.getByRole('navigation', { name: 'Settings sections' }).waitFor();
    await shot(page, size, 'index');
  });

  test(`sp extraction ${size}`, async ({ page }) => {
    await open(page, size, './settings/notifications', {
      settings: [{ key: 'sync.spExtractionMonitoringEnabled', value: false }],
    });
    await openSpRow(page);
    await shot(page, size, 'sp-off', size === 'desktop');
    await page.getByRole('checkbox', { name: 'SP extraction monitoring' }).click();
    await centreSpRow(page);
    await shot(page, size, 'sp-on-no-farm', size === 'desktop');
  });

  test(`sp extraction with a farm ${size}`, async ({ page }) => {
    await open(page, size, './settings/notifications', {
      settings: [
        { key: 'sync.spExtractionMonitoringEnabled', value: true },
        { key: 'sync.spFarmCharacters', value: [ARDEN.id] },
      ],
    });
    await openSpRow(page);
    await shot(page, size, 'sp-on-farm', size === 'desktop');
  });

  for (const connected of [false, true]) {
    const state = connected ? 'director-connected' : 'director';
    test(`discord ${state} ${size}`, async ({ page }) => {
      await open(page, size, './settings/display');
      await visit(page, './settings/display');
      await mockDiscord(page, connected);
      await clientNavigate(page, './discord');
      await page.getByText('Halcyon Forge').first().waitFor();
      await shot(page, size, `discord-${state}`);
    });
  }

  test(`discord member ${size}`, async ({ page }) => {
    await open(page, size, './settings/display', { active: 'mira' });
    await visit(page, './settings/display');
    await mockDiscord(page, false);
    await clientNavigate(page, './discord');
    await page.getByText('Halcyon Forge').first().waitFor();
    await shot(page, size, 'discord-member');
  });

  test(`pi page settings ${size}`, async ({ page }) => {
    await open(page, size, './planetary-industry', { pi: true });
    await page.getByRole('button', { name: /planetary industry settings/i }).click();
    await page.getByRole('dialog').waitFor();
    await shot(page, size, 'modal-pi', false);
  });

  test(`fleets page settings ${size}`, async ({ page }) => {
    await open(page, size, './fleets');
    await page.getByRole('button', { name: /fleets settings/i }).click();
    await page.getByRole('dialog').waitFor();
    await shot(page, size, 'modal-fleets', false);
  });
}
