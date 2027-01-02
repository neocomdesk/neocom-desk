import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { MIRA } from '../world/cast';
import { putRows } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(600_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/production-flow-shots';
mkdirSync(OUT, { recursive: true });

const GROUP_ID = 'fleet-restock';

const plan = (
  id: string,
  name: string,
  blueprintTypeID: number,
  runs: number,
  extra: object = {}
) => ({
  id,
  characterId: MIRA.id,
  name,
  blueprintTypeID,
  runs,
  me: 10,
  te: 20,
  facility: 'npcStation',
  rigLevel: 'none',
  security: 'highsec',
  hubId: 'jita',
  materialSourcing: {},
  updatedAt: Date.now(),
  ...extra,
});

const inGroup = { buildGroupId: GROUP_ID };

async function shoot(page: Page, name: string, wait = 2500) {
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${OUT}/${name}.png`, scale: 'css', fullPage: true });
}

async function step(name: string, run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    console.log('STEP FAILED', name, String(error).slice(0, 400));
  }
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 1100 }, hasTouch: false, isMobile: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);

    test('production flow', async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await hideSandboxNoise(page);
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await openWorld(page, './industry', {
        active: 'mira',
        overview: false,
        warm: false,
        settings: [
          { key: 'industry.jobTrackingSince', value: 0 },
          {
            key: 'sync.industryBuildGroups',
            value: {
              [MIRA.id]: [
                {
                  id: GROUP_ID,
                  name: 'Fleet restock',
                  order: 0,
                  ownedStock: { 34: 400000, 35: 90000 },
                },
              ],
            },
          },
        ],
      });
      await putRows(page, 'buildPlans', [
        plan('pf-hurricane', 'Hurricane', 24703, 19),
        plan('pf-rifter', 'Rifter', 691, 31, inGroup),
        plan('pf-retriever', 'Retriever', 17479, 7, inGroup),
        plan('pf-capbooster', 'Cap Booster 400', 11288, 40, inGroup),
      ]);

      await step('jobs', async () => {
        await page.goto('./industry');
        await page
          .getByRole('radio', { name: 'Active' })
          .or(page.getByRole('button', { name: 'Active', exact: true }))
          .first()
          .waitFor({ timeout: 120_000 });
        if (size === '1440') {
          await page.getByRole('button', { name: 'Show job list' }).click();
        }
        await page
          .getByRole('button', { name: /^Save \d+ finished jobs?$/ })
          .first()
          .waitFor({
            timeout: 120_000,
          });
        await shoot(page, `1-jobs-${size}`);
      });
      await step('dialog', async () => {
        await page
          .getByRole('button', { name: /^Save \d+ finished jobs?$/ })
          .first()
          .click();
        await shoot(page, `2-save-dialog-${size}`, 6000);
        await page
          .getByRole('dialog')
          .getByRole('button', { name: /^Save \d+ jobs?$/ })
          .click();
        await shoot(page, `3-saved-${size}`);
      });
      await step('history', async () => {
        await page
          .getByRole('radio', { name: 'History' })
          .or(page.getByRole('button', { name: 'History', exact: true }))
          .first()
          .click();
        await shoot(page, `4-history-${size}`);
      });
      await step('plan', async () => {
        await page.goto('./industry/plans/pf-hurricane');
        await page
          .getByText(/^To buy for these runs|^Nothing to buy/)
          .waitFor({ timeout: 120_000 });
        await shoot(page, `5-plan-progress-${size}`);
        const next = page.getByRole('textbox', { name: 'Runs to start next for Hurricane' });
        await next.fill('7');
        await shoot(page, `6-plan-next-7-${size}`, 6000);
        await page.getByRole('button', { name: 'Copy list for next runs' }).click();
        await shoot(page, `7-plan-list-copied-${size}`, 1000);
      });
      await step('group', async () => {
        await page.goto(`./industry/groups/${GROUP_ID}`);
        await page
          .getByText(/^To buy for these runs|^Nothing to buy/)
          .waitFor({ timeout: 120_000 });
        await shoot(page, `8-group-progress-${size}`, 6000);
        await page.getByRole('button', { name: 'Split group stock between plans' }).click();
        await shoot(page, `9-group-shared-${size}`, 2000);
      });
      await step('member plan', async () => {
        await page.goto('./industry/plans/pf-rifter');
        await page
          .getByText(/^To buy for these runs|^Nothing to buy/)
          .waitFor({ timeout: 120_000 });
        await shoot(page, `10-member-plan-${size}`, 5000);
      });
    });
  });
}
