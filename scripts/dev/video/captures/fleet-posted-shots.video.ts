import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA } from '../world/cast';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/fleet-posted-shots';
const AFTER = process.env.VIDEO_STAGE !== 'before';
mkdirSync(OUT, { recursive: true });

const MINUTE = 60_000;
const SIZES = [
  ['1440', 1440, 900],
  ['390', 390, 844],
] as const;

function feed(kind: 'many' | 'single') {
  const now = Date.now();
  const row = (
    id: string,
    characterId: number,
    eventId: string,
    title: string,
    body: string,
    minutesAgo: number
  ) => ({ id, characterId, eventId, title, body, firedAt: now - minutesAgo * MINUTE });
  const posted = (opId: string, body: string, minutesAgo: number) =>
    row(
      `${ARDEN.id}:fleetOpPosted:${opId}`,
      ARDEN.id,
      'fleetOpPosted',
      'Fleet op posted',
      body,
      minutesAgo
    );
  return [
    ...(AFTER
      ? [
          ...(kind === 'many'
            ? [
                posted('op-a', 'Sunday Tama roam\nCombat · Sun Dec 27, 19:00 (01:00 EVE)', 4),
                posted('op-b', 'Ice in Nourvukaiken\nMining · Mon Dec 28, 20:00 (02:00 EVE)', 4.02),
              ]
            : []),
          posted(
            'op-c',
            'Structure bash with a very long name for the whole coalition\nCombat · Tue Dec 29, 18:30 (00:30 EVE)',
            4.04
          ),
          row(
            `${MIRA.id}:fleetInviteSent:op-a:1`,
            MIRA.id,
            'fleetInviteSent',
            'Waitlist invite sent',
            'Sunday Tama roam. Accept it in EVE.',
            1
          ),
        ]
      : []),
    row(
      'q1',
      MIRA.id,
      'skillQueueEnding',
      'Skill queue ending',
      `${MIRA.name}'s skill queue runs out in 5 hours.`,
      60
    ),
  ];
}

const shot = async (page: Page, name: string) => {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
};

for (const [size, width, height] of SIZES) {
  test(`posted alert ${size}`, async ({ page }) => {
    page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
    await page.setViewportSize({ width, height });
    await hideSandboxNoise(page);
    await openWorld(page, './overview');
    await putRows(page, 'notificationFeed', feed('many'), { clear: true });
    await page.reload();
    await page
      .getByRole('button', { name: /^Alerts/ })
      .first()
      .click();
    const panel = page.getByRole('dialog').last();
    await panel.getByRole('tab', { name: /^Inbox/ }).waitFor();
    await shot(page, `bell-${size}`);
    if (AFTER) {
      await panel.getByRole('button', { name: /Fleet op posted, 3 alerts/ }).click();
      await shot(page, `bell-open-${size}`);
      await putRows(page, 'notificationFeed', feed('single'), { clear: true });
      await page.reload();
      await page
        .getByRole('button', { name: /^Alerts/ })
        .first()
        .click();
      await panel.getByRole('tab', { name: /^Inbox/ }).waitFor();
      await shot(page, `bell-single-${size}`);
    }
    await page.goto('./settings/notifications?topic=fleet');
    await page.getByText('Fleet op starting').first().waitFor();
    if (AFTER) {
      await page.getByRole('button', { name: 'Which ops' }).click();
      await page
        .getByRole('checkbox', { name: 'Only ops with a ship I can fly' })
        .evaluate((box) => box.scrollIntoView({ block: 'center' }));
    }
    await shot(page, `settings-${size}`);
    if (!AFTER) return;
    for (const name of ['My corp', 'A community']) {
      await page.getByRole('button', { name }).click();
    }
    await page.getByText(/^No alerts until/).waitFor();
    await shot(page, `settings-none-${size}`);
  });
}
