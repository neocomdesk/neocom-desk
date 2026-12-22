import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA, TOBIN } from '../world/cast';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/t-alerts-shots';
mkdirSync(OUT, { recursive: true });
const SIZES = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const HOUR = 3_600_000;

function feed() {
  const now = Date.now();
  const row = (
    id: string,
    characterId: number,
    eventId: string,
    title: string,
    body: string,
    hoursAgo: number,
    extra: object = {}
  ) => ({ id, characterId, eventId, title, body, firedAt: now - hoursAgo * HOUR, ...extra });
  return [
    row(
      'a',
      ARDEN.id,
      'eveNotification',
      'Structure under attack',
      'Halcyon Athanor is under attack in Nourvukaiken.',
      0.2,
      { eveType: 'StructureUnderAttack' }
    ),
    row(
      'q1',
      MIRA.id,
      'skillQueueEnding',
      'Skill queue ending',
      `${MIRA.name}'s skill queue runs out in 5 hours.`,
      1
    ),
    row(
      'p1',
      ARDEN.id,
      'planetaryExtractorExpiring',
      'Extractor expiring',
      `${ARDEN.name}'s extractor on Nourvukaiken IV expires soon.`,
      6
    ),
    row(
      'j1',
      ARDEN.id,
      'industryJobComplete',
      'Industry job complete',
      `${ARDEN.name}: Hurricane manufacturing is ready to deliver.`,
      2
    ),
    row(
      'j2',
      ARDEN.id,
      'industryJobComplete',
      'Industry job complete',
      `${ARDEN.name}: Rifter manufacturing is ready to deliver.`,
      3
    ),
    row(
      'j3',
      MIRA.id,
      'industryJobComplete',
      'Industry job complete',
      `${MIRA.name}: Retriever manufacturing is ready to deliver.`,
      4
    ),
    row(
      'j4',
      TOBIN.id,
      'industryJobComplete',
      'Industry job complete',
      `${TOBIN.name}: Badger manufacturing is ready to deliver.`,
      5
    ),
    row(
      'j5',
      MIRA.id,
      'industryJobComplete',
      'Industry job complete',
      `${MIRA.name}: Vexor manufacturing is ready to deliver.`,
      6
    ),
    row(
      'j6',
      ARDEN.id,
      'industryJobComplete',
      'Industry job complete',
      `${ARDEN.name}: Hornet II manufacturing is ready to deliver.`,
      20
    ),
    row(
      'u1',
      MIRA.id,
      'marketOrderUndercut',
      'Market order undercut',
      `${MIRA.name}'s Tritanium sell order was undercut.`,
      3
    ),
    row(
      'u2',
      TOBIN.id,
      'marketOrderUndercut',
      'Market order undercut',
      `${TOBIN.name}'s Pyerite sell order was undercut.`,
      8
    ),
    row('m1', TOBIN.id, 'newMail', 'New mail', `${TOBIN.name} has new mail from Aria Vance.`, 7),
    row(
      'd1',
      ARDEN.id,
      'marketOrderFilled',
      'Order filled',
      `${ARDEN.name}'s Drake order filled.`,
      3,
      { dismissedAt: now - 0.5 * HOUR }
    ),
    row(
      'dj1',
      ARDEN.id,
      'industryJobComplete',
      'Industry job complete',
      `${ARDEN.name}: Rifter manufacturing is ready to deliver.`,
      5,
      { dismissedAt: now - 0.2 * HOUR }
    ),
    row(
      'dj2',
      ARDEN.id,
      'industryJobComplete',
      'Industry job complete',
      `${ARDEN.name}: Drake manufacturing is ready to deliver.`,
      6,
      { dismissedAt: now - 0.2 * HOUR }
    ),
    row(
      'dj3',
      MIRA.id,
      'industryJobComplete',
      'Industry job complete',
      `${MIRA.name}: Vexor manufacturing is ready to deliver.`,
      7,
      { dismissedAt: now - 0.2 * HOUR }
    ),
    row(
      'd2',
      MIRA.id,
      'walletBalanceChanged',
      'Wallet changed',
      `${MIRA.name}'s wallet rose by 12,400,000 ISK.`,
      28,
      { dismissedAt: now - 26 * HOUR }
    ),
  ];
}

async function shoot(page: Page, name: string) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css' });
}

for (const [size, viewport] of Object.entries(SIZES)) {
  test(`alerts ${size}`, async ({ page, context }) => {
    await context.grantPermissions(['notifications']);
    await page.setViewportSize(viewport);
    await hideSandboxNoise(page);
    await openWorld(page, './overview');
    await putRows(page, 'notificationFeed', feed(), { clear: true });
    await page.reload();
    await page
      .getByRole('button', { name: /^Alerts/ })
      .first()
      .click();
    const panel = page.getByRole('dialog').last();
    await panel.getByRole('tab', { name: /^Inbox/ }).waitFor();
    await shoot(page, `${size}-inbox`);
    await panel.getByRole('button', { name: /Industry job complete, 6 alerts/ }).click();
    await shoot(page, `${size}-group-open`);
    await panel.getByRole('button', { name: /^More actions for Skill queue/ }).click();
    await shoot(page, `${size}-snooze-menu`);
    await page.keyboard.press('Escape');
    await panel.getByRole('tab', { name: 'Done' }).click();
    await panel.getByRole('button', { name: /Industry job complete.*3/ }).click();
    await shoot(page, `${size}-done`);

    await setSetting(page, 'notifications.testPushSupported', true);
    await setSetting(page, 'notifications.projectionUploadedAt', Date.now() - 2 * HOUR);
    for (const permission of ['default', 'granted']) {
      await page.addInitScript((value) => {
        Object.defineProperty(Notification, 'permission', { get: () => value });
      }, permission);
      await page.waitForTimeout(500);
      await page.goto('./settings/notifications');
      await page.getByText('What reaches you').first().waitFor();
      if (size === 'mobile') {
        await shoot(page, `${size}-settings-${permission}`);
        await page.getByRole('button', { name: /What reaches you/ }).click();
      }
      await shoot(page, `${size}-reach-${permission}`);
      if (size === 'mobile') await page.keyboard.press('Escape');
    }
    await page.getByText('What reaches you').first().waitFor();
    if (size === 'mobile') await page.getByRole('button', { name: /What reaches you/ }).click();
    await page.getByRole('switch', { name: 'Quiet time' }).click();
    await page.getByRole('switch', { name: 'Closed: things with a known time' }).click();
    await shoot(page, `${size}-reach-toggled`);
  });
}
