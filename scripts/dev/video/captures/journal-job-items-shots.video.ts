import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { HOUR_MS } from '../../../../src/lib/age';
import { ARDEN, NPC } from '../world/cast';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
const OUT = process.env.VIDEO_OUT ?? '.cache/journal-job-items-shots';
const SIZES = [
  ['1440', 1440, 900],
  ['390', 390, 844],
] as const;

function journal() {
  const rows: [string, number, number | undefined, string][] = [
    ['industry_job_tax', -186, 810_000, 'Industry facility tax (Job ID: 810000)'],
    ['manufacturing', -2_339, 810_000, 'Manufacturing job fee (Job ID: 810000)'],
    ['industry_job_tax', -43_538, 810_001, 'Industry facility tax (Job ID: 810001)'],
    ['manufacturing', -546_824, 810_001, 'Manufacturing job fee (Job ID: 810001)'],
    ['manufacturing', -4_977, 999_999, 'Manufacturing job fee (Job ID: 999999)'],
    ['player_trading', 0, undefined, 'Direct trade'],
  ];
  return rows.map(([ref_type, amount, jobId, description], index) => ({
    id: 5_000 - index,
    date: new Date(Date.now() - (index + 1) * HOUR_MS).toISOString(),
    ref_type,
    amount,
    balance: 4_282_000_000 + index * 1_000,
    first_party_id: ARDEN.id,
    second_party_id: NPC.scc.id,
    description,
    ...(jobId !== undefined && { context_id: jobId, context_id_type: 'industry_job_id' }),
  }));
}

test('journal job items shots', async ({ browser, baseURL }) => {
  mkdirSync(OUT, { recursive: true });
  for (const [name, width, height] of SIZES) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height },
      colorScheme: 'dark',
      hasTouch: width < 600,
      isMobile: width < 600,
    });
    const page = await context.newPage();
    await openWorld(page, './wallet/journal', {
      active: ARDEN,
      before: async (p) => {
        await p.route(new RegExp(`/characters/${ARDEN.id}/wallet/journal`), async (route) =>
          route.fulfill({
            json: journal(),
            headers: {
              'access-control-allow-origin': '*',
              'access-control-expose-headers': 'x-pages',
              'x-pages': '1',
            },
          })
        );
      },
    });
    await hideSandboxNoise(page);
    await page.getByText('Job ID: 999999').first().waitFor();
    await page.waitForTimeout(3_000);
    await page.screenshot({ path: `${OUT}/journal-${name}.png` });
    await context.close();
  }
});
