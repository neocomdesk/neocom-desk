import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { detailFor, type Colony } from '../../../../e2e/support/piColonies';
import { answerSde } from '../../../../e2e/support/mockSde';
import { piTier } from '../../../../src/engine/pi/chain';
import type { PiData } from '../../../../src/sde/types';
import { ARDEN, MIRA } from './cast';

const HOUR = 3_600_000;
export const PI_UNIT_PRICE = [5, 550, 7_000, 60_000, 600_000];
const OUTPUT_OF: Record<number, number> = { 2267: 2398, 2268: 3645, 2309: 2390, 2310: 3683 };
const SCHEMATIC_NAMES: Record<number, string> = {
  126: 'Reactive Metals',
  121: 'Water',
  123: 'Electrolytes',
  124: 'Oxygen',
};

export const NOURVUKAIKEN = 30001376;
export const TUNTTARAS = 30001379;
export const OHBOCHI = 30001435;

export interface WorldColony extends Colony {
  launchpadUnits?: number;
}

export const ARDEN_COLONIES: WorldColony[] = [
  {
    planetId: 40087770,
    systemId: NOURVUKAIKEN,
    type: 'barren',
    level: 4,
    extracts: [2267, 2267],
    heads: 8,
    expiresInHours: -3,
    installedHoursAgo: 72,
  },
  {
    planetId: 40087783,
    systemId: NOURVUKAIKEN,
    type: 'gas',
    level: 5,
    extracts: [2309, 2310],
    heads: 7,
    expiresInHours: 40,
    launchpadUnits: 44000,
  },
  {
    planetId: 40087774,
    systemId: NOURVUKAIKEN,
    type: 'temperate',
    level: 4,
    extracts: [2268],
    heads: 9,
    expiresInHours: 55,
    idleBasics: 2,
  },
];

export const MIRA_COLONIES: WorldColony[] = [
  {
    planetId: 40087944,
    systemId: TUNTTARAS,
    type: 'gas',
    level: 5,
    extracts: [2309],
    heads: 7,
    expiresInHours: 6,
  },
  {
    planetId: 40087933,
    systemId: TUNTTARAS,
    type: 'barren',
    level: 4,
    extracts: [2267],
    heads: 8,
    expiresInHours: 50,
  },
  {
    planetId: 40087938,
    systemId: TUNTTARAS,
    type: 'temperate',
    level: 4,
    extracts: [2268],
    heads: 9,
    expiresInHours: 60,
  },
];

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

function richDetail(colony: WorldColony, now: number) {
  const detail = detailFor(colony, now) as {
    pins: Record<string, unknown>[];
    links: unknown[];
    routes: unknown[];
  };
  const routes: unknown[] = [];
  const per = colony.basicsPerEcu ?? 2;
  colony.extracts.forEach((product, i) => {
    for (let j = 0; j < per; j += 1) {
      routes.push({
        route_id: 1000 + i * 10 + j,
        source_pin_id: 100 + i,
        destination_pin_id: 200 + i * 2 + j,
        content_type_id: product,
        quantity: 1500,
      });
      routes.push({
        route_id: 2000 + i * 10 + j,
        source_pin_id: 200 + i * 2 + j,
        destination_pin_id: 1,
        content_type_id: OUTPUT_OF[product],
        quantity: 20,
      });
    }
  });
  for (const pin of detail.pins) {
    if (pin.pin_id === 1) {
      pin.contents = [
        {
          type_id: colony.extracts[0] ? OUTPUT_OF[colony.extracts[0]] : 2398,
          amount: colony.launchpadUnits ?? 4200,
        },
      ];
    }
    if (typeof pin.schematic_id === 'number')
      pin.last_cycle_start = new Date(now - 10 * 60_000).toISOString();
  }
  return { ...detail, routes };
}

export async function mockCharacterPlanets(
  page: Page,
  characterId: number,
  colonies: WorldColony[]
) {
  const now = Date.now();
  await page.route(`https://esi.evetech.net/characters/${characterId}/planets**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    const match = path.match(/\/planets\/(\d+)\/?$/);
    if (match) {
      const colony = colonies.find((c) => c.planetId === Number(match[1]));
      return route.fulfill(colony ? json(richDetail(colony, now)) : { status: 404, body: '{}' });
    }
    return route.fulfill(
      json(
        colonies.map((c) => ({
          solar_system_id: c.systemId,
          planet_id: c.planetId,
          planet_type: c.type,
          owner_id: characterId,
          last_update: new Date(now - HOUR).toISOString(),
          upgrade_level: c.level,
          num_pins: c.extracts.length + 1,
        }))
      )
    );
  });
}

export async function mockPiSkillsFor(page: Page, characterId: number, consolidation: number) {
  await page.route(`https://esi.evetech.net/characters/${characterId}/skills`, (route) =>
    route.fulfill(
      json({
        skills: [
          {
            skill_id: 2505,
            trained_skill_level: 5,
            active_skill_level: 5,
            skillpoints_in_skill: 1,
          },
          {
            skill_id: 2495,
            trained_skill_level: consolidation,
            active_skill_level: consolidation,
            skillpoints_in_skill: 1,
          },
        ],
        total_sp: 2,
        unallocated_sp: 0,
      })
    )
  );
}

function unitPrice(typeId: number, pi: PiData): number {
  try {
    return PI_UNIT_PRICE[piTier(typeId, pi)];
  } catch {
    return 600_000;
  }
}

export async function mockPiHubPrices(page: Page) {
  const pi = JSON.parse(
    readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
  ) as PiData;
  await page.route('https://market.fuzzwork.co.uk/**', async (route) => {
    const types = new URL(route.request().url()).searchParams.get('types') ?? '';
    const body: Record<string, unknown> = {};
    for (const raw of types.split(',').filter(Boolean)) {
      const sell = unitPrice(Number(raw), pi);
      body[raw] = {
        buy: { max: sell * 0.95, volume: 500_000, orderCount: 40 },
        sell: { min: sell, volume: 500_000, orderCount: 40 },
      };
    }
    await route.fulfill(json(body));
  });
}

export async function installPiWorld(page: Page): Promise<void> {
  await mockCharacterPlanets(page, ARDEN.id, ARDEN_COLONIES);
  await mockCharacterPlanets(page, MIRA.id, MIRA_COLONIES);
  await mockPiSkillsFor(page, ARDEN.id, 5);
  await mockPiSkillsFor(page, MIRA.id, 5);
  await mockPiHubPrices(page);
  await answerSde(page, 'planetSchematics', (id) => ({
    name: { en: SCHEMATIC_NAMES[id] ?? `Schematic ${id}` },
    cycleTime: 1800,
  }));
}
