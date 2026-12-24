import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { hideSandboxNoise } from '../kit/recorder';
import { openWorld } from '../world/world';

test.setTimeout(900_000);
const OUT = process.env.VIDEO_OUT ?? 'test-results/battle-by-ship-shots';
mkdirSync(OUT, { recursive: true });

const AT = Date.UTC(2026, 11, 20, 16, 51);
const [RED, BLUE, ALLY] = [99000101, 99000102, 98000103];
const [LESHAK, VINDICATOR, GUARDIAN, SABRE, FEROX, BASILISK, CAPSULE, AZBEL] = [
  47271, 17740, 11987, 22456, 16227, 11985, 670, 35826,
];

const NAMES: Record<number, string> = {
  [RED]: 'Northwind Compact',
  [BLUE]: 'Celestial Reach Holdings',
  [ALLY]: 'Coldwater Syndicate',
};
const FIRST = ['Leto', 'Maximus', 'Hung', 'Kendra', 'Soliic', 'Juvenile', 'Kokayne', 'Sardonis'];
const LAST = ['Zhansu', 'Corpus', 'Solow', 'Souterre', 'Malitar', 'Dawkins', 'Arakus'];
const nameOf = (id: number) => NAMES[id] ?? `${FIRST[id % FIRST.length]} ${LAST[id % LAST.length]}`;

interface Pilot {
  id: number;
  alliance?: number;
  corporation: number;
  ship: number;
}

const fleet = (from: number, group: number, ships: [ship: number, count: number][]): Pilot[] =>
  ships
    .flatMap(([ship, count]) => Array.from({ length: count }, () => ship))
    .map((ship, i) => ({
      id: from + i,
      ...(group === ALLY ? { corporation: group } : { alliance: group, corporation: group + 500 }),
      ship,
    }));

const HUNTERS = [
  ...fleet(95000100, RED, [
    [LESHAK, 22],
    [VINDICATOR, 3],
    [GUARDIAN, 2],
  ]),
  ...fleet(95000200, ALLY, [[SABRE, 1]]),
];
const DEFENDERS = fleet(95000300, BLUE, [
  [FEROX, 9],
  [BASILISK, 3],
]);

const party = (pilot: Pilot) => ({
  characterID: pilot.id,
  corporationID: pilot.corporation,
  ...(pilot.alliance ? { allianceID: pilot.alliance } : {}),
  shipTypeID: pilot.ship,
});

let nextKill = 130000000;
const kill = (
  minute: number,
  victim: Record<string, number>,
  attackers: Pilot[],
  value: number
) => {
  const killID = nextKill++;
  return {
    killID,
    dttm: { $date: { $numberLong: String(AT + minute * 60_000) } },
    victim,
    involved: attackers.map((pilot, i) => ({ ...party(pilot), finalBlow: i === 0 })),
    zkb: { hash: `h${killID}`, totalValue: value },
  };
};

const lost = (minute: number, pilot: Pilot, by: Pilot[], value: number) =>
  kill(minute, party(pilot), by, value);

const structureOnly = () => [
  kill(0, { corporationID: BLUE + 500, allianceID: BLUE, shipTypeID: AZBEL }, HUNTERS, 20.2e9),
];

const fight = () => [
  ...structureOnly(),
  ...DEFENDERS.slice(0, 7).map((pilot, i) =>
    lost(
      1 + i,
      pilot,
      HUNTERS.slice(i, i + 9),
      pilot.ship === FEROX ? 92e6 + i * 1e6 : 310e6 + i * 1e6
    )
  ),
  ...DEFENDERS.slice(0, 3).map((pilot, i) =>
    lost(2 + i, { ...pilot, ship: CAPSULE }, HUNTERS.slice(0, 4), 12e6)
  ),
  lost(5, HUNTERS[2]!, DEFENDERS.slice(0, 8), 640e6),
  lost(7, HUNTERS[25]!, DEFENDERS.slice(2, 12), 410e6),
];

const BATTLES = { structure: structureOnly, fight };

const install = (battle: keyof typeof BATTLES) => async (page: Page) => {
  await page.route('**/kills/days/**', (route) => route.fulfill({ status: 503 }));
  await page.route('**/kills/latest/**', (route) => route.fulfill({ status: 503 }));
  await page.route('https://zkillboard.com/api/related/**', (route) =>
    route.fulfill({
      json: {
        summary: {
          teamA: { kills: Object.fromEntries(BATTLES[battle]().map((k) => [k.killID, k])) },
          teamB: { kills: {} },
        },
      },
    })
  );
  await page.route('**/universe/names**', (route) => {
    const ids = route.request().postDataJSON() as number[];
    return route.fulfill({
      json: ids.map((id) => ({ id, name: nameOf(id), category: 'character' })),
    });
  });
};

for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['tablet', { width: 768, height: 900 }],
  ['mobile', { width: 390, height: 844 }],
] as const) {
  for (const battle of Object.keys(BATTLES) as (keyof typeof BATTLES)[]) {
    test(`${battle}, ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await hideSandboxNoise(page);
      await openWorld(page, './travel/battles/Tama/2026-12-20-1651', {
        warm: false,
        before: install(battle),
      });
      await page.getByRole('heading', { name: /Battle in/ }).waitFor({ timeout: 90_000 });
      await page.getByText('Northwind Compact').first().waitFor({ timeout: 90_000 });
      await page.waitForTimeout(3000);
      await page.screenshot({
        path: `${OUT}/${battle}-${label}.png`,
        scale: 'css',
        fullPage: true,
      });
      const shot = async (state: string) => {
        await page.waitForTimeout(2000);
        await page.screenshot({
          path: `${OUT}/${battle}-${state}-${label}.png`,
          scale: 'css',
          fullPage: true,
        });
      };
      await page.getByRole('button', { name: 'Pilots of Leshak' }).click();
      await shot('hull');
      await page.getByRole('button', { name: 'Pilots of Leshak' }).click();
      await page.getByRole('button', { name: /Coldwater Syndicate/ }).click();
      await shot('filtered');
      await page.getByRole('button', { name: /Coldwater Syndicate/ }).click();
      await page.getByRole('button', { name: 'Pilot', exact: true }).last().click();
      await page.getByRole('button', { name: 'Pilots of Northwind Compact' }).click();
      await shot('by-pilot');
    });
  }
}
