import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { detailFor, type Colony } from '../../../../e2e/support/piColonies';
import { answerSde } from '../../../../e2e/support/mockSde';
import { HOUR_MS } from '../../../../src/lib/age';
import { ARDEN, MIRA, SYSTEMS, TOBIN } from './cast';
import { worldNow } from './clock';
import { characterSkills } from './skills';

const JITA_PI_PRICES = JSON.parse(
  readFileSync(resolve(process.cwd(), 'e2e/support/piJitaPrices.json'), 'utf8')
) as Record<string, readonly [buy: number, sell: number]>;
const COOLANT_PIN = 400;
const RAW_OF: Record<number, number> = { 126: 2267, 121: 2268, 123: 2309, 124: 2310 };
const OUTPUT_OF: Record<number, number> = { 2267: 2398, 2268: 3645, 2309: 2390, 2310: 3683 };
const SCHEMATIC_NAMES: Record<number, string> = {
  126: 'Reactive Metals',
  121: 'Water',
  123: 'Electrolytes',
  124: 'Oxygen',
};

interface WorldColony extends Colony {
  launchpadUnits?: number;
  coolantFactory?: boolean;
}

const ARDEN_COLONIES: WorldColony[] = [
  {
    planetId: 40087770,
    systemId: SYSTEMS.nourvukaiken,
    type: 'barren',
    level: 4,
    extracts: [2267, 2267],
    heads: 8,
    expiresInHours: -3,
    installedHoursAgo: 72,
  },
  {
    planetId: 40087783,
    systemId: SYSTEMS.nourvukaiken,
    type: 'gas',
    level: 5,
    extracts: [2309, 2310],
    heads: 7,
    expiresInHours: 40,
    launchpadUnits: 44000,
    coolantFactory: true,
  },
  {
    planetId: 40087774,
    systemId: SYSTEMS.nourvukaiken,
    type: 'temperate',
    level: 4,
    extracts: [2268],
    heads: 9,
    expiresInHours: 55,
    idleBasics: 2,
  },
  {
    planetId: 40091325,
    systemId: SYSTEMS.ohbochi,
    type: 'storm',
    level: 4,
    extracts: [2309],
    heads: 8,
    expiresInHours: 30,
  },
  {
    planetId: 40091337,
    systemId: SYSTEMS.ohbochi,
    type: 'oceanic',
    level: 4,
    extracts: [2268],
    heads: 9,
    expiresInHours: 26,
  },
];

const MIRA_COLONIES: WorldColony[] = [
  {
    planetId: 40087944,
    systemId: SYSTEMS.tunttaras,
    type: 'gas',
    level: 5,
    extracts: [2309],
    heads: 7,
    expiresInHours: 6,
  },
  {
    planetId: 40087933,
    systemId: SYSTEMS.tunttaras,
    type: 'barren',
    level: 4,
    extracts: [2267],
    heads: 8,
    expiresInHours: 50,
  },
  {
    planetId: 40087938,
    systemId: SYSTEMS.tunttaras,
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
        destination_pin_id: colony.coolantFactory && product === 2309 ? COOLANT_PIN : 1,
        content_type_id: OUTPUT_OF[product],
        quantity: 20,
      });
    }
  });
  if (colony.coolantFactory) {
    detail.pins.push({
      pin_id: COOLANT_PIN,
      type_id: 2470,
      latitude: 0.55,
      longitude: 1.55,
      schematic_id: 66,
    });
    detail.links.push({ source_pin_id: 1, destination_pin_id: COOLANT_PIN, link_level: 0 });
    routes.push({
      route_id: 3001,
      source_pin_id: 1,
      destination_pin_id: COOLANT_PIN,
      content_type_id: 3645,
      quantity: 40,
    });
    routes.push({
      route_id: 3000,
      source_pin_id: COOLANT_PIN,
      destination_pin_id: 1,
      content_type_id: 9832,
      quantity: 10,
    });
  }
  for (const pin of detail.pins) {
    if (pin.pin_id === 1) {
      pin.contents = [
        {
          type_id: colony.extracts[0] ? OUTPUT_OF[colony.extracts[0]] : 2398,
          amount: colony.launchpadUnits ?? 4200,
        },
        ...(colony.coolantFactory ? [{ type_id: 3645, amount: 600 }] : []),
      ];
    }
    const rawInput = typeof pin.schematic_id === 'number' ? RAW_OF[pin.schematic_id] : undefined;
    if (rawInput && !colony.extracts.every((e) => e === 2267 && colony.expiresInHours! < 0))
      pin.contents = [{ type_id: rawInput, amount: 24_000 }];
    if (typeof pin.schematic_id === 'number')
      pin.last_cycle_start = new Date(now - 10 * 60_000).toISOString();
  }
  return { ...detail, routes };
}

async function mockCharacterPlanets(page: Page, characterId: number, colonies: WorldColony[]) {
  await page.route(`https://esi.evetech.net/characters/${characterId}/planets**`, (route) => {
    const now = worldNow();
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
          last_update: new Date(now - HOUR_MS).toISOString(),
          upgrade_level: c.level,
          num_pins: c.extracts.length + 1,
        }))
      )
    );
  });
}

async function mockPiSkillsFor(page: Page, characterId: number) {
  await page.route(`https://esi.evetech.net/characters/${characterId}/skills**`, (route) => {
    const base = characterSkills(characterId);
    const piSkills = [2505, 2495].map((skill_id) => ({
      skill_id,
      trained_skill_level: 5,
      active_skill_level: 5,
      skillpoints_in_skill: 256_000,
    }));
    const skills = [
      ...base.skills.filter((s) => !piSkills.some((p) => p.skill_id === s.skill_id)),
      ...piSkills,
    ];
    return route.fulfill(json({ ...base, skills }));
  });
}

async function mockPiHubPrices(page: Page) {
  await page.route('https://market.fuzzwork.co.uk/**', (route) => {
    const types = new URL(route.request().url()).searchParams.get('types') ?? '';
    const ids = types.split(',').filter(Boolean);
    if (!ids.every((id) => id in JITA_PI_PRICES)) return route.fallback();
    return route.fulfill(
      json(
        Object.fromEntries(
          ids.map((id) => [
            id,
            {
              buy: { max: JITA_PI_PRICES[id][0], volume: 500_000, orderCount: 40 },
              sell: { min: JITA_PI_PRICES[id][1], volume: 500_000, orderCount: 40 },
            },
          ])
        )
      )
    );
  });
}

export async function installPiWorld(page: Page): Promise<void> {
  await mockCharacterPlanets(page, ARDEN.id, ARDEN_COLONIES);
  await mockCharacterPlanets(page, MIRA.id, MIRA_COLONIES);
  await mockPiSkillsFor(page, ARDEN.id);
  await mockPiSkillsFor(page, MIRA.id);
  await mockPiHubPrices(page);
  await page.route(`https://esi.evetech.net/characters/${TOBIN.id}/planets**`, (route) =>
    route.fulfill(json([]))
  );
  await answerSde(page, 'planetSchematics', (id) => ({
    name: { en: SCHEMATIC_NAMES[id] ?? `Schematic ${id}` },
    cycleTime: 1800,
  }));
}
