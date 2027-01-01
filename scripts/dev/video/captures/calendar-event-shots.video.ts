import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { EMPTY_ATTENDANCE } from '../../../../src/engine/fleets/attendance';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { ALLIANCE, ARDEN, TOBIN } from '../world/cast';
import { worldNow } from '../world/clock';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(120_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/calendar-event-shots';
mkdirSync(OUT, { recursive: true });

const WIDTHS = [
  [1440, 900],
  [390, 844],
] as const;

interface Shown {
  title: string;
  inMs: number;
  duration: number;
  importance: number;
  owner_id: number;
  owner_name: string;
  owner_type: string;
  response: string;
  text: string;
}

const SPARSE: Shown = {
  title: 'Moon pop',
  inMs: 6 * DAY_MS + 4 * HOUR_MS,
  duration: 60,
  importance: 0,
  owner_id: TOBIN.id,
  owner_name: TOBIN.name,
  owner_type: 'character',
  response: 'not_responded',
  text: '6d',
};

const FULL: Shown = {
  title: 'Fortizar armor timer: defend the Nourvukaiken staging structure',
  inMs: 17 * HOUR_MS + 30 * MINUTE_MS,
  duration: 120,
  importance: 1,
  owner_id: ALLIANCE.id,
  owner_name: ALLIANCE.name,
  owner_type: 'alliance',
  response: 'accepted',
  text: 'Form up 30 minutes early in the staging Fortizar.<br>Doctrine: Ferox. Logi and links wanted.',
};

const opRow = (id: string, name: string, calendarEventId: number | null) => ({
  id,
  characterId: ARDEN.id,
  creatorName: ARDEN.name,
  bossId: ARDEN.id,
  bossName: ARDEN.name,
  name,
  type: 'combat',
  audience: { kind: 'private', id: null, name: '' },
  startsAt: worldNow() + DAY_MS,
  formUp: '',
  briefing: '',
  calendarEventId,
  fits: [],
  takesSignUps: false,
  hasWaitlist: false,
  pilotLimit: 50,
  fleetId: null,
  startedAt: null,
  endedAt: null,
  trackStatus: 'off',
  attendance: EMPTY_ATTENDANCE,
  signUps: [],
  waiting: [],
});

async function openEvent(page: Page, shown: Shown, ops: (() => object)[] = []) {
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await hideSandboxNoise(page);
  await openWorld(page, './calendar', {
    warm: false,
    before: async (p) => {
      const date = () =>
        new Date(Math.ceil(worldNow() / HOUR_MS) * HOUR_MS + shown.inMs).toISOString();
      const reply = (body: () => unknown) => ({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify(body()),
      });
      await p.route(`https://esi.evetech.net/**/characters/${ARDEN.id}/calendar**`, (route) =>
        route.fulfill(
          reply(() => [
            {
              event_id: 1,
              event_date: date(),
              title: shown.title,
              importance: shown.importance,
              event_response: shown.response,
            },
          ])
        )
      );
      await p.route(`https://esi.evetech.net/**/characters/${ARDEN.id}/calendar/1**`, (route) =>
        route.fulfill(reply(() => ({ ...shown, event_id: 1, date: date() })))
      );
    },
  });
  if (ops.length > 0) {
    await putRows(
      page,
      'fleetOps',
      ops.map((op) => op())
    );
    await page.reload();
  }
  await page.getByRole('button', { name: shown.title }).first().click({ timeout: 60_000 });
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Accept' })
    .waitFor({ timeout: 30_000 });
}

async function snap(page: Page, name: string) {
  await page.mouse.move(5, 5);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

for (const [width, height] of WIDTHS) {
  test.describe(`at ${width}`, () => {
    test.use({ viewport: { width, height } });

    test('unanswered', async ({ page }) => {
      await openEvent(page, SPARSE);
      await snap(page, `unanswered-${width}`);
      const menu = page.getByRole('button', { name: 'Add to calendar' });
      await menu.click();
      await snap(page, `calendar-menu-${width}`);
      await page.keyboard.press('Escape');
      await page.getByRole('link', { name: SPARSE.owner_name }).click();
      await snap(page, `host-info-${width}`);
    });

    test('accepted, with its fleet op', async ({ page }) => {
      await openEvent(page, FULL, [() => opRow('a', 'Nourvukaiken armor timer defence', 1)]);
      await snap(page, `accepted-${width}`);
    });

    test('ops to link', async ({ page }) => {
      await openEvent(page, { ...SPARSE, text: '', duration: 0 }, [
        () => opRow('a', 'Nourvukaiken armor timer defence', null),
        () => opRow('b', 'Sunday mining fleet in the Nourvukaiken ice belt with boosts', null),
      ]);
      await snap(page, `no-details-${width}`);
      const menu = page.getByRole('dialog').getByRole('button', { name: 'Fleet op', exact: true });
      await menu.click();
      await snap(page, `fleet-menu-${width}`);
      await page.getByRole('menuitem', { name: 'Make fleet op' }).click();
      await snap(page, `new-op-${width}`);
    });
  });
}
