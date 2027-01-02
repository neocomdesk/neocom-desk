import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { CORS } from '../world/firebaseRoutes';
import { COMMUNITY_ID, P_ARDEN } from '../scenes/v11-communities/data';
import { seedCircle } from '../scenes/v11-communities/seed';
import { openV11 } from '../scenes/v11-communities/world';

test.setTimeout(600_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t8050-shots';
const AFTER = process.env.VIDEO_STAGE !== 'before';
mkdirSync(OUT, { recursive: true });

const SIZES = [
  ['1440', 1440, 900],
  ['390', 390, 844],
] as const;

type State = 'none' | 'pending' | 'connected' | 'paused';

const install = (paused: boolean) => ({
  guildId: '900000000000000001',
  applicationId: '1584309525375094886',
  guildName: 'Cold Harbor Haulers',
  channels: paused ? { requests: '800000000000000001' } : {},
  options: { pledges: false, names: false, locations: false },
  connectedByName: P_ARDEN.name,
  connectedAt: Date.now(),
  updatedAt: 1,
  paused,
});

function answer(state: State, action: string): unknown {
  if (action === 'startCommunityDiscordCallable') {
    return {
      code: 'K7QH2MPX',
      expiresAt: Date.now() + 840_000,
      installUrl: 'https://discord.com/oauth2/authorize?client_id=1584309525375094886',
    };
  }
  if (action === 'getCommunityDiscordCallable') {
    if (state === 'none') return { install: null, pending: null };
    if (state === 'pending') {
      return { install: null, pending: { code: 'K7QH2MPX', expiresAt: Date.now() + 840_000 } };
    }
    return { install: install(state === 'paused'), pending: null };
  }
  if (action === 'listCommunityDiscordGuildCallable') {
    return {
      channels: [
        { id: '800000000000000001', name: 'request-board' },
        { id: '800000000000000002', name: 'fleet-ops' },
        { id: '800000000000000003', name: 'admins' },
      ],
      roles: [],
    };
  }
  return undefined;
}

async function installDiscordCall(page: Page, state: () => State) {
  await page.route('**/communityCall', async (route) => {
    const request = route.request();
    const action = (request.postDataJSON() as { data?: { action?: string } } | null)?.data?.action;
    const result = action ? answer(state(), action) : undefined;
    if (result === undefined) return route.fallback();
    await route.fulfill({
      status: 200,
      headers: CORS,
      contentType: 'application/json',
      body: JSON.stringify({ result }),
    });
  });
}

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

const openManage = async (page: Page) => {
  await page.getByRole('button', { name: /^Manage/ }).click();
};

for (const [size, width, height] of SIZES) {
  test(`community discord ${size}`, async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await page.setViewportSize({ width, height });
    await seedCircle();
    await hideSandboxNoise(page);
    let state: State = 'none';
    const home = `./communities?community=${COMMUNITY_ID}`;
    await openV11(page, P_ARDEN, home);
    await installDiscordCall(page, () => state);
    await openManage(page);
    await shot(page, `menu-${size}`);
    if (!AFTER) return;
    for (const next of ['none', 'pending', 'connected', 'paused'] as const) {
      state = next;
      await page.goto(home);
      await openManage(page);
      await page.getByRole('menuitem', { name: 'Discord' }).click();
      const dialog = page.getByRole('dialog');
      await dialog
        .getByText(
          {
            none: /Post new Requests/,
            pending: /K7QH2MPX/,
            connected: /Anyone who can read/,
            paused: /Posting is paused/,
          }[next]
        )
        .waitFor();
      await shot(page, `${next === 'none' ? 'not-connected' : next}-${size}`);
      if (next === 'none') {
        await dialog.getByRole('button', { name: 'Start connecting' }).click();
        await dialog.getByText(/K7QH2MPX/).waitFor();
        await shot(page, `started-${size}`);
      }
      if (next === 'connected') {
        await dialog.getByRole('combobox', { name: 'New Requests' }).click();
        await page.getByRole('option', { name: '#request-board' }).click();
        await dialog.getByRole('checkbox', { name: /Pledges/ }).click();
        await dialog.getByRole('button', { name: 'Save' }).scrollIntoViewIfNeeded();
        await shot(page, `connected-edited-${size}`);
      }
    }
    await page.goto(`${home}&tab=ops`);
    await page
      .getByRole('button', { name: /New (fleet )?op/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Post to Discord').scrollIntoViewIfNeeded();
    await shot(page, `fleet-op-${size}`);
  });
}
