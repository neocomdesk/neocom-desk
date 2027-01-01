import { test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { DAY_MS, HOUR_MS, MINUTE_MS } from '../../../../src/lib/age';
import { hideSandboxNoise } from '../kit/recorder';
import { worldNow } from '../world/clock';
import { CORS, installMint } from '../world/firebaseRoutes';
import { P_ARDEN } from '../world/pilots';
import { openWorld } from '../world/world';

test.setTimeout(300_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago', deviceScaleFactor: 1 });

const OUT = process.env.VIDEO_OUT ?? 'test-results/moon-pop-modal-shots';
mkdirSync(OUT, { recursive: true });

const AT = Date.parse('2026-12-31T19:00:00Z');
const MOON_ID = 40_000_004;
const CORPORATION_ID = 98_000_001;

const iso = (offsetMs: number) => new Date(worldNow() + offsetMs).toISOString();

const pop = (overrides: Record<string, unknown>) => ({
  extractionId: 'x',
  moonId: MOON_ID,
  structureId: 1_000_000_000_001,
  refineryName: 'Ainsan - Palomino Prospecting',
  solarSystemId: 30_001_376,
  popTime: 'ready',
  popAt: iso(5 * DAY_MS + 13 * HOUR_MS),
  readyAt: iso(5 * DAY_MS + 13 * HOUR_MS),
  autoFractureAt: iso(5 * DAY_MS + 16 * HOUR_MS),
  fractured: false,
  startedAt: iso(-5 * DAY_MS),
  expiresAt: iso(7 * DAY_MS + 16 * HOUR_MS),
  ore: [
    { typeId: 45490, quantity: 264_069 },
    { typeId: 45492, quantity: 140_409 },
    { typeId: 45493, quantity: 54_157 },
  ],
  notes: '',
  ratePct: 8,
  corporationId: CORPORATION_ID,
  syncedAt: worldNow() - 39 * MINUTE_MS,
  ...overrides,
});

const STATES = [
  { name: 'upcoming', overrides: {} },
  {
    name: 'notes-mined-stale',
    overrides: {
      popAt: iso(-5 * HOUR_MS),
      readyAt: iso(-5 * HOUR_MS),
      autoFractureAt: iso(-2 * HOUR_MS),
      expiresAt: iso(43 * HOUR_MS),
      notes: 'Fleet forms on the Fortizar 15 minutes before. Boosts provided, bring a Retriever.',
      syncedAt: Date.parse('2026-12-30T23:00:00Z'),
    },
  },
];

const WIDTHS = [
  ['1440', { width: 1440, height: 960 }],
  ['390', { width: 390, height: 844 }],
] as const;

for (const state of STATES) {
  for (const [width, viewport] of WIDTHS) {
    test(`shared pop modal, ${state.name} ${width}`, async ({ page }) => {
      page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
      await page.setViewportSize(viewport);
      await hideSandboxNoise(page);
      const id = `${CORPORATION_ID}_${state.name}`;
      await openWorld(page, `./calendar?pop=${id}`, {
        at: AT,
        warm: false,
        before: async (p) => {
          await installMint(p, { [P_ARDEN.id]: P_ARDEN.ownerHash });
          await p.route('**/corpTaxBookCall', (route) =>
            route.fulfill({
              status: route.request().method() === 'OPTIONS' ? 204 : 200,
              headers: CORS,
              contentType: 'application/json',
              body: JSON.stringify({ result: { pops: [pop({ ...state.overrides, id })] } }),
            })
          );
        },
      });
      const dialog = page.getByRole('dialog');
      await dialog.getByText('Zeolites').waitFor({ timeout: 60_000 });
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${OUT}/${state.name}-${width}.png`, scale: 'css' });
    });
  }
}
