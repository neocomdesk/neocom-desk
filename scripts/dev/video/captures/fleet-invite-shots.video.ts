import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { SCENE_AT, openV22, v22Ops } from '../scenes/v22-fleets/world';
import { putRows } from '../world/seed';
import { ARDEN } from '../world/cast';
import { SEEDED_OP } from '../../sandbox/fleetSeed';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/fleet-invite-shots';
const AFTER = process.env.VIDEO_STAGE !== 'before';
mkdirSync(OUT, { recursive: true });

const MINUTE = 60_000;
const SIZES = [
  ['1440', 1440, 900],
  ['390', 390, 844],
] as const;

interface Entry {
  characterId: number;
  name: string;
  at: number;
  invitedAt?: number;
}
type Op = Record<string, unknown> & {
  id: string;
  signUps: Entry[];
  waiting: Entry[];
  attendance: { pilots: object[] };
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};

async function installInvites(page: Page) {
  const refused = new Set<number>();
  await page.route(/cloudfunctions\.net|esi\.evetech\.net\/corporations\/98000000\//, (route) =>
    route.abort()
  );
  await page.route(/esi\.evetech\.net\/(latest\/)?fleets\/\d+\/members/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.method() !== 'POST') return route.fallback();
    const { character_id } = request.postDataJSON() as { character_id: number };
    return refused.has(character_id)
      ? route.fulfill({
          status: 422,
          headers: CORS,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'The character is not online' }),
        })
      : route.fulfill({ status: 204, headers: CORS });
  });
  return refused;
}

const live = (patch: (op: Op) => Partial<Op>) => {
  const op = structuredClone(v22Ops().find((o) => o.id === SEEDED_OP.live)) as unknown as Op;
  return { ...op, ...patch(op) };
};

async function open(page: Page, op: Op, tab = 'signups') {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openV22(page, './fleets');
  const refused = await installInvites(page);
  await putRows(page, 'fleetOps', [op]);
  await page.goto(`./fleets/${op.id}?tab=${tab}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Overview' }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3500);
  return refused;
}

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css', fullPage: true });
};

for (const [size, width, height] of SIZES) {
  test.describe(size, () => {
    test.use({ viewport: { width, height } });

    test(`boss sign-ups ${size}`, async ({ page }) => {
      const op = live((o) => ({
        trackStatus: 'off',
        signUps: o.signUps.slice(0, 9),
        attendance: { ...o.attendance, pilots: o.attendance.pilots.slice(0, 7) },
      }));
      const refused = await open(page, op);
      await shot(page, `boss-signups-${size}`);
      if (!AFTER) return;
      refused.add(op.waiting[1]!.characterId);
      const waitlist = page.getByRole('table', { name: 'Waitlist' });
      await waitlist
        .getByRole('button', { name: /^Invite/ })
        .nth(0)
        .click();
      await waitlist
        .getByRole('button', { name: /^Invite/ })
        .nth(1)
        .click();
      await page
        .getByRole('table', { name: 'Sign-ups' })
        .getByRole('button', { name: /^Invite/ })
        .first()
        .click();
      await page.waitForTimeout(1200);
      await shot(page, `boss-invited-${size}`);
    });

    test(`pilot overview ${size}`, async ({ page }) => {
      const op = live((o) => ({
        characterId: 91_000_000,
        creatorName: 'Juno Castellan',
        bossId: 91_000_000,
        bossName: 'Juno Castellan',
        waiting: [
          {
            ...o.waiting[0]!,
            characterId: ARDEN.id,
            name: ARDEN.name,
            invitedAt: SCENE_AT - MINUTE,
          },
          ...o.waiting.slice(1),
        ],
      }));
      await open(page, op, 'overview');
      await shot(page, `pilot-${size}`);
    });
  });
}
