import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { SCENE_AT, openV22, v22Ops } from '../scenes/v22-fleets/world';
import { ALL_SCOPES, putRows } from '../world/seed';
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
  answer?: string;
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

type Failure = 'refused' | 'unknown' | 'no-fleet' | 'offline' | 'unconfirmed';

async function installInvites(page: Page) {
  const failing = new Map<number, Failure>();
  let noFleet = false;
  await page.route(/cloudfunctions\.net|esi\.evetech\.net\/corporations\/98000000\//, (route) =>
    route.abort()
  );
  await page.route(/esi\.evetech\.net\/(latest\/)?characters\/\d+\/fleet/, (route) =>
    noFleet ? route.fulfill(errorOf(404, 'Character is not in a fleet')) : route.fallback()
  );
  await page.route(/esi\.evetech\.net\/(latest\/)?fleets\/\d+\/members/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.method() !== 'POST') return route.fallback();
    const { character_id } = request.postDataJSON() as { character_id: number };
    const failure = failing.get(character_id);
    noFleet = failure === 'no-fleet';
    switch (failure) {
      case 'refused':
        return route.fulfill(errorOf(422, 'The character is not online'));
      case 'unknown':
        return route.fulfill(errorOf(422, ''));
      case 'no-fleet':
        return route.fulfill(errorOf(404, 'The fleet does not exist'));
      case 'offline':
        return route.abort();
      case 'unconfirmed':
        return;
      default:
        return route.fulfill({ status: 204, headers: CORS });
    }
  });
  return failing;
}

const errorOf = (status: number, error: string) => ({
  status,
  headers: CORS,
  contentType: 'application/json',
  body: JSON.stringify({ error }),
});

const FAILURE_TEXT: Record<Failure, string> = {
  refused: 'EVE said',
  unknown: 'EVE refused',
  'no-fleet': 'not in a fleet',
  offline: 'You are offline',
  unconfirmed: 'No answer from EVE',
};
const WITHOUT_INVITES = ALL_SCOPES.filter((scope) => scope !== 'esi-fleets.write_fleet.v1');

const live = (patch: (op: Op) => Partial<Op>) => {
  const op = structuredClone(v22Ops().find((o) => o.id === SEEDED_OP.live)) as unknown as Op;
  return { ...op, ...patch(op) };
};

async function open(page: Page, op: Op, tab = 'signups', scopes = ALL_SCOPES) {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openV22(page, './fleets', { scopes });
  const failing = await installInvites(page);
  await putRows(page, 'fleetOps', [op]);
  await page.goto(`./fleets/${op.id}?tab=${tab}`, { waitUntil: 'domcontentloaded' });
  await page.getByRole('tab', { name: 'Overview' }).waitFor({ timeout: 60_000 });
  await page.waitForTimeout(3500);
  return failing;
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
      const failing = await open(page, op);
      await shot(page, `boss-signups-${size}`);
      if (!AFTER) return;
      failing.set(op.waiting[1]!.characterId, 'refused');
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

    test(`each failure ${size}`, async ({ page }) => {
      test.skip(!AFTER);
      const op = live((o) => ({
        trackStatus: 'off',
        name: 'Sunday evening Tama and Nourvukaiken roam with logistics and links',
        waiting: [
          { ...o.waiting[0]!, name: 'Maximiliana Konstantinopolsky-Reyes III' },
          { ...o.waiting[1]!, invitedAt: SCENE_AT - 4 * MINUTE },
          ...o.waiting.slice(2),
        ],
        signUps: o.signUps
          .slice(0, 9)
          .map((entry, i) => (i === 8 ? { ...entry, invitedAt: SCENE_AT - 14 * MINUTE } : entry)),
        attendance: { ...o.attendance, pilots: o.attendance.pilots.slice(0, 7) },
      }));
      const failing = await open(page, op);
      const press = (list: string) =>
        page
          .getByRole('table', { name: list })
          .getByRole('button', { name: /^Invite/ })
          .first()
          .click();
      const pilot = op.waiting[0]!.characterId;
      for (const kind of ['refused', 'unknown', 'no-fleet', 'offline', 'unconfirmed'] as const) {
        failing.set(pilot, kind);
        await press('Waitlist');
        await page
          .getByText(/^Maximiliana Konstantinopolsky-Reyes III: /)
          .filter({ hasText: FAILURE_TEXT[kind] })
          .waitFor({ timeout: 90_000 });
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${OUT}/failure-${kind}-${size}.png`, scale: 'css' });
      }
      for (const entry of op.signUps) failing.set(entry.characterId, 'refused');
      await press('Sign-ups');
      await page
        .getByRole('table', { name: 'Sign-ups' })
        .getByText('Invite failed')
        .waitFor({ timeout: 30_000 });
      await shot(page, `signups-failed-${size}`);
      failing.delete(pilot);
      await press('Waitlist');
      const unrecorded = page.getByText(/got no pop-up from the app/).first();
      const pressed = Date.now();
      const said = await unrecorded.waitFor({ timeout: 90_000 }).then(
        () => true,
        () => false
      );
      console.log('no pop-up toast', size, said, Date.now() - pressed);
      await page.waitForTimeout(300);
      if (said) await page.screenshot({ path: `${OUT}/no-popup-${size}.png`, scale: 'css' });
    });

    test(`permission ${size}`, async ({ page }) => {
      test.skip(!AFTER);
      const op = live(() => ({ trackStatus: 'off' }));
      await open(page, op, 'signups', WITHOUT_INVITES);
      await page
        .getByRole('table', { name: 'Waitlist' })
        .getByRole('button', { name: 'Invite' })
        .first()
        .click();
      await page.getByRole('dialog', { name: 'Invite to fleet' }).waitFor();
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/permission-${size}.png`, scale: 'css' });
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

test.describe('1024', () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  test('headings 1024', async ({ page }) => {
    const op = live((o) => ({
      trackStatus: 'off',
      signUps: o.signUps.map((entry, index) =>
        index % 6 === 3 || entry.answer === 'maybe'
          ? {
              ...entry,
              skills: { missing: [], canFlyFitIds: [] },
              readiness: { ready: false, assetsAt: SCENE_AT },
            }
          : entry
      ),
      attendance: { ...o.attendance, pilots: o.attendance.pilots.slice(0, 7) },
    }));
    await open(page, op);
    await shot(page, 'boss-signups-1024');
    const over = await page.getByRole('table').evaluateAll((tables) =>
      tables.map((table) => {
        const panel = table.closest('section') ?? table.parentElement!;
        return table.getBoundingClientRect().right - panel.getBoundingClientRect().right;
      })
    );
    expect(Math.max(...over)).toBeLessThanOrEqual(0);
  });
});
