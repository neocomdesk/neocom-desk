import { mkdirSync } from 'node:fs';
import { test, type Page } from '@playwright/test';
import { openWorld } from '../world/world';
import { accessTokenFor, ALL_SCOPES, putRows } from '../world/seed';
import { perfPilots } from '../scenes/perf/roster';
import { EXP_SECONDS } from '../../../../e2e/support/mockSso';
import { DAY_MS } from '../../../../src/lib/age';

const OUT = process.env.VIDEO_OUT ?? '.cache/t7727-shots';
mkdirSync(OUT, { recursive: true });
test.setTimeout(300_000);

const pilots = perfPilots(6, true).map((pilot) =>
  pilot.index === 1 ? { ...pilot, name: 'Bartholomewfeatherstonehaugh02' } : pilot
);

async function seed(page: Page, view: 'card' | 'table', language: string) {
  await openWorld(page, './privacy.html', { visitor: true, warm: false });
  await putRows(
    page,
    'characters',
    pilots.map((pilot) => ({
      characterId: pilot.id,
      name: pilot.name,
      ownerHash: pilot.ownerHash,
      addedAt: Date.now() - (100 - pilot.index) * DAY_MS,
    }))
  );
  await putRows(
    page,
    'tokens',
    pilots.map((pilot) => ({
      characterId: pilot.id,
      accessToken: accessTokenFor(pilot, ALL_SCOPES),
      refreshToken: `fake-refresh-${pilot.id}`,
      expiresAt: EXP_SECONDS * 1000,
      scopes: [...ALL_SCOPES],
    }))
  );
  await putRows(page, 'settings', [
    { key: 'activeCharacterId', value: pilots[0].id },
    { key: 'charactersViewMode', value: view },
    {
      key: 'overviewGroups',
      value: {
        groups: [{ id: 'g1', name: 'Miners', characterIds: [pilots[2].id] }],
        updatedAt: 1,
      },
    },
  ]);
  await page.evaluate((code) => localStorage.setItem('neocom.language', code), language);
}

const SHOTS = [
  { view: 'card', language: 'en' },
  { view: 'table', language: 'en' },
  { view: 'table', language: 'ja' },
] as const;

for (const width of [1440, 390]) {
  for (const { view, language } of SHOTS) {
    test(`${view} ${language} ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await seed(page, view, language);
      await page.goto('./characters');
      await page.getByRole('main').getByText('Bartholomew Featherstonehaugh 01').first().waitFor();
      await page.waitForTimeout(4_000);
      await page.screenshot({ path: `${OUT}/${view}-${language}-${width}.png` });
    });
  }
}
