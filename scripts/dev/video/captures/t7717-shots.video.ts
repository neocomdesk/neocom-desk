import { test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
test.use({ locale: 'en-US', timezoneId: 'America/Chicago' });

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7717-shots';
mkdirSync(OUT, { recursive: true });

const LANGS = (process.env.T_LANGS ?? 'de,ru').split(',');
const WIDTHS = (process.env.T_WIDTHS ?? '1440,390,320').split(',').map(Number);

test('industry screens in long languages', async ({ page }) => {
  await hideSandboxNoise(page);
  await openWorld(page, './characters');
  const base = {
    characterId: 90000001,
    me: 2,
    te: 4,
    facility: 'npcStation',
    security: 'high',
    hubId: 'amarr',
    buildSystemId: 30001376,
    updatedAt: Date.now(),
  };
  await putRows(page, 'buildPlans', [
    { ...base, id: 'p1', name: 'Hurricane', blueprintTypeID: 24703, runs: 5, buildGroupId: 'g1' },
    { ...base, id: 'p2', name: 'Drake', blueprintTypeID: 24699, runs: 3, buildGroupId: 'g1' },
    { ...base, id: 'p3', name: 'Rifter', blueprintTypeID: 691, runs: 10 },
  ]);
  await setSetting(page, 'sync.industryBuildGroups', {
    '90000001': [{ id: 'g1', name: 'Doctrine', order: 0 }],
  });
  const label = (lang: string, key: string): string =>
    key
      .split('.')
      .reduce(
        (node, part) => (node as Record<string, unknown>)[part],
        JSON.parse(readFileSync(`src/i18n/locales/${lang}.json`, 'utf-8')) as unknown
      ) as string;
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const states: [string, string, (lang: string) => Promise<void>][] = [
    ['plans', './industry/plans', async () => {}],
    ['plan', './industry/plans/p1', async () => {}],
    ['group', './industry/groups/g1', async () => {}],
    [
      'minerals',
      './industry/groups/g1',
      async (l) =>
        page.getByText(label(l, 'industry.groupGetMinerals'), { exact: true }).first().click(),
    ],
    [
      'compare',
      './industry/plans?plans.compare=1',
      async (l) => {
        for (const box of await page.getByRole('checkbox').all()) await box.check();
        await button(label(l, 'industry.compareHandle').replace('{{count}}', '3')).click();
      },
    ],
  ];
  for (const lang of LANGS) {
    await page.evaluate((l) => localStorage.setItem('neocom.language', l), lang);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width === 1440 ? 1100 : 844 });
      for (const [name, path, act] of states) {
        await page.goto(path);
        await page.waitForTimeout(3500);
        await act(lang);
        await page.waitForTimeout(2500);
        await page.screenshot({
          path: `${OUT}/${name}-${lang}-${width}.png`,
          scale: 'css',
          fullPage: name !== 'minerals',
        });
      }
    }
  }
});
