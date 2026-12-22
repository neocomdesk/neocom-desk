import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { mockPlannerColonies, type Colony } from '../../../../e2e/support/piColonies';
import { CHARACTER_ID } from '../../../../e2e/support/fixtureData';
import { hideSandboxNoise } from '../kit/recorder';
import { ARDEN, MIRA, TOBIN } from '../world/cast';
import { putRows, setSetting } from '../world/seed';
import { openWorld } from '../world/world';

test.setTimeout(180_000);

const OUT = process.env.VIDEO_OUT ?? 'test-results/t7754-shots';
mkdirSync(OUT, { recursive: true });

const HOUR = 3_600_000;
const CONSOLIDATION = 2495;
const UNREAD = { id: 90000077, name: 'Rhea Callisto-Vandermeer of Lonetrek' };
const OWN: Colony[] = [40009077, 40009080].map((planetId, i) => ({
  planetId,
  systemId: 30000142,
  type: ['barren', 'temperate'][i],
  level: 4,
  extracts: [2267],
  heads: 8,
}));

const planet = (characterId: number, planetId: number, type: string) => ({
  solar_system_id: 30000142,
  planet_id: planetId,
  planet_type: type,
  owner_id: characterId,
  last_update: new Date(Date.now() - 5 * HOUR).toISOString(),
  upgrade_level: 4,
  num_pins: 1,
});

const detail = () => ({
  links: [],
  routes: [],
  pins: [
    {
      pin_id: 100,
      type_id: 2848,
      latitude: 0.3,
      longitude: 1.1,
      install_time: new Date(Date.now() - 20 * HOUR).toISOString(),
      expiry_time: new Date(Date.now() + 52 * HOUR).toISOString(),
      extractor_details: {
        heads: [{ head_id: 0, latitude: 0.3, longitude: 1.1 }],
        product_type_id: 2267,
        qty_per_cycle: 6000,
        cycle_time: 1800,
      },
    },
  ],
});

const cached = (characterId: number, key: string, value: unknown) => ({
  characterId,
  key,
  value,
  fetchedAt: Date.now() - 2 * HOUR,
});

const skills = (characterId: number, level: number) =>
  cached(characterId, 'skills', {
    total_sp: 1,
    skills: [
      {
        skill_id: CONSOLIDATION,
        trained_skill_level: level,
        active_skill_level: level,
        skillpoints_in_skill: 1,
      },
    ],
  });

async function seedAlts(page: Page) {
  await putRows(page, 'characters', [
    { characterId: UNREAD.id, name: UNREAD.name, ownerHash: 'WORLD-UNREAD', addedAt: 1 },
  ]);
  await putRows(page, 'tokens', [
    {
      characterId: UNREAD.id,
      accessToken: 'fake',
      refreshToken: 'fake',
      expiresAt: Date.now() + 1000 * HOUR,
      scopes: ['esi-planets.manage_planets.v1'],
    },
  ]);
  await putRows(page, 'esiCache', [
    cached(MIRA.id, 'planets', [planet(MIRA.id, 40009082, 'gas')]),
    cached(MIRA.id, 'planet:40009082', detail()),
    skills(MIRA.id, 0),
    cached(TOBIN.id, 'planets', []),
    skills(TOBIN.id, 4),
    cached(UNREAD.id, 'planets', [planet(UNREAD.id, 40000005, 'oceanic')]),
    cached(UNREAD.id, 'planet:40000005', detail()),
  ]);
  await setSetting(page, 'piColoniesShowAlts', true);
}

for (const [size, use] of [
  ['1440', { viewport: { width: 1440, height: 1000 }, hasTouch: false }],
  ['390', { viewport: { width: 390, height: 844 }, hasTouch: true }],
] as const) {
  test.describe(size, () => {
    test.use(use);
    for (const [state, own] of [
      ['headers', OWN],
      ['own-empty', []],
    ] as const) {
      test(state, async ({ page }) => {
        await hideSandboxNoise(page);
        await openWorld(page, './planetary-industry/colonies', {
          overview: false,
          warm: false,
          before: async (p) => {
            await mockPlannerColonies(p, OWN);
            await p.route(`https://esi.evetech.net/characters/${CHARACTER_ID}/planets**`, (r) =>
              r.fulfill({
                contentType: 'application/json',
                body: JSON.stringify(
                  /\/planets\/\d+/.test(r.request().url())
                    ? detail()
                    : own.map((c) => planet(ARDEN.id, c.planetId, c.type))
                ),
              })
            );
          },
        });
        await seedAlts(page);
        await page.reload();
        const headers = page.locator('[data-character-group-header]');
        await expect(headers).toHaveCount(4, { timeout: 60_000 });
        await expect(headers.first()).toContainText(/\d of \d planets/);
        await page.waitForTimeout(3000);
        const panel = page.locator('section', { has: headers.first() }).last();
        await panel.screenshot({ path: `${OUT}/${state}-${size}.png`, scale: 'css' });
        console.log(size, state, await headers.allInnerTexts());
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
          false
        );
      });
    }
  });
}
