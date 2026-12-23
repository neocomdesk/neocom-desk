import type { PlanetType } from '@/engine/pi/goalTypes';

export type ColonyGroup = 'now' | 'worth' | 'running';

export interface ForecastLine {
  icon: number | 'pad';
  name: string;
  when: string;
  at?: string;
  tone: 'danger' | 'warning' | 'dim';
}

export interface SampleColony {
  id: string;
  name: string;
  type: PlanetType;
  product: string;
  productId: number;
  group: ColonyGroup;
  todo: string | null;
  when: string;
  at: string;
  note?: string;
  whenTone: 'danger' | 'warning' | 'dim';
  worth: string | null;
  steps: { id: string; text: string; worth: string | null; plans?: boolean; idle?: boolean }[];
  facts: { label: string; value: string }[];
  pilot?: Pilot;
  forecast?: ForecastLine[];
  quiet?: string;
  office?: { typeId: number; name: string; units: string; m3: string }[];
}

const COMMAND_CENTER = { label: 'Command Center', value: 'Level 4 · CPU 26%, power 59%' };

export const COLONIES: SampleColony[] = [
  {
    id: 't1',
    forecast: [
      {
        icon: 3645,
        name: '2 factories: Water',
        when: 'Ran dry, out of Aqueous Liquids',
        at: 'Tue 19:42',
        tone: 'danger',
      },
      {
        icon: 9832,
        name: '1 factory: Coolant',
        when: 'Runs dry in 18 h, out of Electrolytes',
        at: 'Wed 16:42',
        tone: 'warning',
      },
    ],
    name: 'Tanoo I',
    type: 'temperate',
    product: 'Water, Coolant',
    productId: 9832,
    group: 'now',
    todo: 'Restart the extractor, add a second Coolant factory',
    when: 'Stopped 3 h ago',
    at: 'Tue 19:42',
    whenTone: 'danger',
    worth: '+1.2M/day',
    steps: [
      { id: 'a', text: 'Restart the Aqueous Liquids extractor', worth: '+1M/day' },
      {
        id: 'b',
        text: 'Add a second Coolant factory, using the surplus from Tanoo V',
        worth: '+178.6K/day',
        plans: true,
      },
    ],
    facts: [
      { label: 'Extractor', value: 'Aqueous Liquids, 9 heads, stopped' },
      { label: 'Factories', value: '2 making Water, 1 making Coolant' },
      { label: 'Command Center', value: 'Level 4 · CPU 35%, power 75%' },
    ],
  },
  {
    id: 't3',
    quiet: 'Nothing fills or runs dry before the extractors stop (6 h).',
    name: 'Tanoo III',
    type: 'barren',
    product: 'Reactive Metals',
    productId: 2398,
    group: 'now',
    todo: 'Restart the extractors',
    when: 'Stops in 6 h',
    at: 'Wed 04:42',
    whenTone: 'warning',
    worth: 'keeps 1.2M/day',
    steps: [{ id: 'a', text: 'Restart both Base Metals extractors', worth: 'keeps 1.2M/day' }],
    facts: [
      { label: 'Extractors', value: '2 on Base Metals, 8 heads each, stop Wed 04:42' },
      COMMAND_CENTER,
    ],
  },
  {
    id: 't2',
    quiet: 'Nothing fills or runs dry before the extractors stop (44 h).',
    name: 'Tanoo II',
    type: 'temperate',
    product: 'Water',
    productId: 3645,
    group: 'worth',
    todo: 'Swap an idle factory for 5 extractor heads',
    when: 'Any time',
    at: '',
    whenTone: 'dim',
    worth: '+450.8K/day',
    steps: [
      { id: 'a', text: 'Remove 1 factory that has no input', worth: null },
      { id: 'b', text: 'Add 5 extractor heads on Aqueous Liquids', worth: '+450.8K/day' },
    ],
    facts: [
      { label: 'Extractor', value: 'Aqueous Liquids, 8 heads, stops Thu 18:42' },
      COMMAND_CENTER,
    ],
  },
  {
    id: 't4',
    quiet: 'Nothing fills or runs dry before the extractors stop (40 h).',
    name: 'Tanoo IV',
    type: 'oceanic',
    product: 'Water',
    productId: 3645,
    group: 'running',
    todo: null,
    when: 'Restart in 40 h',
    at: 'Thu 14:42',
    whenTone: 'dim',
    worth: null,
    steps: [],
    facts: [
      { label: 'Extractors', value: '2 on Aqueous Liquids, 8 heads each, stop Thu 14:42' },
      COMMAND_CENTER,
    ],
  },
  {
    id: 't5',
    forecast: [
      { icon: 'pad', name: 'Launchpad', when: 'Full in 47 h', at: 'Thu 21:42', tone: 'warning' },
      {
        icon: 2390,
        name: '4 factories: Electrolytes',
        when: 'Fed until the extractors stop',
        tone: 'dim',
      },
    ],
    office: [{ typeId: 2390, name: 'Electrolytes', units: '5,400', m3: '1,026' }],
    name: 'Tanoo V',
    type: 'gas',
    product: 'Electrolytes',
    productId: 2390,
    group: 'running',
    todo: null,
    when: 'Restart in 2 d 4 h',
    at: 'Fri 02:42',
    note: 'Storage fills first, in 47 h',

    whenTone: 'dim',
    worth: null,
    steps: [
      { id: 'a', text: 'Optional: remove 2 idle factories to free room', worth: null, idle: true },
    ],
    facts: [
      { label: 'Extractors', value: 'Ionic Solutions and Noble Gas, 7 heads each, stop Fri 02:42' },
      COMMAND_CENTER,
    ],
  },
  {
    id: 't6',
    quiet: 'Nothing fills or runs dry before the extractors stop (2 d 12 h).',
    name: 'Tanoo VI',
    type: 'oceanic',
    product: 'Water',
    productId: 3645,
    group: 'running',
    todo: null,
    when: 'Restart in 2 d 12 h',
    at: 'Fri 10:42',
    whenTone: 'dim',
    worth: null,
    steps: [
      { id: 'a', text: 'Optional: remove 2 idle factories to free room', worth: null, idle: true },
    ],
    facts: [
      { label: 'Extractor', value: 'Aqueous Liquids, 9 heads, stops Fri 10:42' },
      COMMAND_CENTER,
    ],
  },
];

export const ALL_RUNNING: SampleColony[] = COLONIES.map((colony) =>
  colony.group === 'running'
    ? colony
    : {
        ...colony,
        group: 'running',
        todo: null,
        when: 'Restart in 23 h',
        note: undefined,
        at: 'Wed 21:42',
        whenTone: 'dim',
        worth: null,
        steps: [],
        forecast: undefined,
        quiet: 'Nothing fills or runs dry before the extractors stop (23 h).',
        facts: colony.facts.map((fact) =>
          fact.label.startsWith('Extractor')
            ? {
                ...fact,
                value: fact.value.replace(/(stopped|stops? \w{3} [\d:]+)$/, 'next stop Wed 21:42'),
              }
            : fact
        ),
      }
);

export interface Pilot {
  name: string;
}

export const ME: Pilot = { name: 'Kestrel Vane' };
const ORSA: Pilot = { name: 'Orsa Tellemar' };
const ILEN: Pilot = { name: 'Ilen Varro' };

const altFacts = (extractor: string) => [{ label: 'Extractor', value: extractor }, COMMAND_CENTER];

export const ALT_COLONIES: SampleColony[] = [
  {
    id: 'a1',
    name: 'Sasta IV',
    type: 'lava',
    product: 'Silicon',
    productId: 9828,
    group: 'now',
    todo: 'Restart the extractor',
    when: 'Stopped 5 h ago',
    at: 'Tue 17:42',
    whenTone: 'danger',
    worth: null,
    steps: [{ id: 'a', text: 'Restart the Felsic Magma extractor', worth: null }],
    facts: altFacts('Felsic Magma, 8 heads, stopped'),
    pilot: ORSA,
  },
  {
    id: 'a3',
    name: 'Jark II',
    type: 'barren',
    product: 'Precious Metals',
    productId: 2399,
    group: 'now',
    todo: 'Restart the extractor',
    when: 'Stops in 3 h',
    at: 'Wed 01:42',
    whenTone: 'warning',
    worth: null,
    steps: [{ id: 'a', text: 'Restart the Noble Metals extractor', worth: null }],
    facts: altFacts('Noble Metals, 9 heads, stops Wed 01:42'),
    pilot: ILEN,
  },
  {
    id: 'a2',
    name: 'Sasta VI',
    type: 'plasma',
    product: 'Toxic Metals',
    productId: 2400,
    group: 'running',
    todo: null,
    when: 'Restart in 31 h',
    at: 'Thu 05:42',
    whenTone: 'dim',
    worth: null,
    steps: [],
    facts: altFacts('Heavy Metals, 8 heads, stops Thu 05:42'),
    pilot: ORSA,
  },
];

export const ISK_PER_DAY: Record<string, string> = {
  Water: '636.1K',
  'Industrial Fibers': '1M',
  'Reactive Metals': '538.6K',
  Biofuels: '531.6K',
  Proteins: '1.2M',
  Electrolytes: '746.1K',
  Bacteria: '565.6K',
  Oxygen: '652.6K',
  'Precious Metals': '1.1M',
  Biomass: '1.5M',
  'Oxidizing Compound': '1M',
  Biocells: '953.3K',
  Coolant: '1.1M',
  Fertilizer: '1.2M',
  'Genetically Enhanced Livestock': '1.3M',
  Livestock: '1.2M',
  'Mechanical Parts': '1.1M',
  Nanites: '774.4K',
  Oxides: '1M',
  Polytextiles: '858.2K',
  'Supertensile Plastics': '1.6M',
  'Synthetic Oil': '842.1K',
  'Test Cultures': '1M',
  'Viral Agent': '1.3M',
  'Water-Cooled CPU': '757.3K',
  Condensates: '2M',
  'Cryoprotectant Solution': '5.7M',
  'Hermetic Membranes': '7.5M',
  'Industrial Explosives': '3.2M',
  'Synthetic Synapses': '4.1M',
};

export interface BuildIdea {
  typeId: number;
  name: string;
  tier: 1 | 2;
  planet: PlanetType;
  isk: string;
  haul: string;
  setup: string;
  warn?: { label: string; short: string; full: string };
}

const P1_SETUP = '2 extractors, 2 basic factories';
const P2_SETUP = '2 extractors, 2 basic factories, 1 advanced factory';

export const IDEAS: BuildIdea[] = [
  {
    typeId: 3779,
    name: 'Biomass',
    tier: 1,
    planet: 'oceanic',
    isk: '1.5M',
    haul: '2,298',
    setup: P1_SETUP,
  },
  {
    typeId: 3775,
    name: 'Viral Agent',
    tier: 2,
    planet: 'oceanic',
    isk: '1.3M',
    haul: '630',
    setup: P2_SETUP,
  },
  {
    typeId: 15317,
    name: 'Genetically Enhanced Livestock',
    tier: 2,
    planet: 'oceanic',
    isk: '1.3M',
    haul: '630',
    setup: P2_SETUP,
    warn: {
      label: 'Price',
      short: 'Price spike',
      full: '34% above its 90-day average, so it may not last',
    },
  },
  {
    typeId: 2395,
    name: 'Proteins',
    tier: 1,
    planet: 'temperate',
    isk: '1.2M',
    haul: '2,298',
    setup: P1_SETUP,
  },
  {
    typeId: 3693,
    name: 'Fertilizer',
    tier: 2,
    planet: 'temperate',
    isk: '1.2M',
    haul: '630',
    setup: P2_SETUP,
    warn: {
      label: 'Sales',
      short: 'Thin sales',
      full: 'You would sell 120 a day, but The Forge only trades 310 (39%). Counted at 93 a day.',
    },
  },
];

export const MORE_IDEAS: BuildIdea[] = [
  {
    typeId: 2399,
    name: 'Precious Metals',
    tier: 1,
    planet: 'barren',
    isk: '1.1M',
    haul: '2,298',
    setup: P1_SETUP,
  },
  {
    typeId: 2319,
    name: 'Test Cultures',
    tier: 2,
    planet: 'barren',
    isk: '1M',
    haul: '630',
    setup: P2_SETUP,
  },
  {
    typeId: 2392,
    name: 'Oxidizing Compound',
    tier: 1,
    planet: 'gas',
    isk: '1M',
    haul: '2,298',
    setup: P1_SETUP,
  },
  {
    typeId: 2397,
    name: 'Industrial Fibers',
    tier: 1,
    planet: 'temperate',
    isk: '1M',
    haul: '2,298',
    setup: P1_SETUP,
  },
];

export interface NewPlanet {
  type: PlanetType;
  label: string;
  typeId: number;
  product: string;
  isk: string;
  gain: string;
}

export const NEW_PLANETS: NewPlanet[] = [
  {
    type: 'ice',
    label: 'Ice',
    typeId: 2312,
    product: 'Supertensile Plastics',
    isk: '1.6M',
    gain: '950K',
  },
  {
    type: 'lava',
    label: 'Lava',
    typeId: 9840,
    product: 'Transmitter',
    isk: '1.3M',
    gain: '650K',
  },
  {
    type: 'plasma',
    label: 'Plasma',
    typeId: 9840,
    product: 'Transmitter',
    isk: '1.3M',
    gain: '650K',
  },
  {
    type: 'storm',
    label: 'Storm',
    typeId: 9830,
    product: 'Rocket Fuel',
    isk: '1.3M',
    gain: '650K',
  },
];

export const BIGGER_CHAINS = [
  { typeId: 2361, name: 'Hermetic Membranes', isk: '7.5M' },
  { typeId: 2367, name: 'Cryoprotectant Solution', isk: '5.7M' },
  { typeId: 2346, name: 'Synthetic Synapses', isk: '4.1M' },
];

export interface RebuildStep {
  id: string;
  icon: number | 'command' | 'factory';
  text: string;
  detail: string;
}

export const rebuildStages = (extractors: 1 | 2): { title: string; steps: RebuildStep[] }[] => [
  {
    title: 'Make room',
    steps: [
      { id: 'cc', icon: 'command', text: 'Command Center', detail: 'Level 4 → 5' },
      {
        id: 'rm',
        icon: 'factory',
        text: 'Remove 4 basic factories',
        detail: 'The ones making Water',
      },
    ],
  },
  {
    title: 'Extract',
    steps: [
      {
        id: 'e1',
        icon: 2073,
        text: 'Microorganisms',
        detail: extractors === 1 ? 'Move the extractor you have' : 'Move the first extractor',
      },
      {
        id: 'e2',
        icon: 2286,
        text: 'Planktic Colonies',
        detail: extractors === 1 ? 'Add a second extractor' : 'Move the second extractor',
      },
    ],
  },
  {
    title: 'Build',
    steps: [
      { id: 'b1', icon: 2393, text: 'Bacteria', detail: '1 basic factory' },
      { id: 'b2', icon: 3779, text: 'Biomass', detail: '1 basic factory' },
      { id: 'b3', icon: 3775, text: 'Viral Agent', detail: '1 advanced factory' },
    ],
  },
  {
    title: 'Connect',
    steps: [
      { id: 'c1', icon: 2073, text: 'Microorganisms', detail: 'To the Bacteria factory' },
      { id: 'c2', icon: 2286, text: 'Planktic Colonies', detail: 'To the Biomass factory' },
      { id: 'c3', icon: 2393, text: 'Bacteria and Biomass', detail: 'To the Viral Agent factory' },
      { id: 'c4', icon: 3775, text: 'Viral Agent', detail: 'To the launchpad' },
    ],
  },
];

export const HAUL_CHANGES = [
  { id: 't6', name: 'Tanoo VI', extractors: 1, saves: '1,668' },
  { id: 't4', name: 'Tanoo IV', extractors: 2, saves: '1,668' },
] as const;

export interface Place {
  id: number;
  name: string;
}

export const TANOO: Place = { id: 30000001, name: 'Tanoo' };
export const JITA: Place = { id: 30000142, name: 'Jita' };

export interface Fact {
  label: string;
  value: string;
  place?: Place;
}

export interface MixChange {
  typeId: number;
  name: string;
  how: string;
  where: string;
  gain: string;
  facts: Fact[];
  warn?: string;
}

export const MIX: MixChange[] = [
  {
    typeId: 2312,
    name: 'Supertensile Plastics',
    how: 'Haul between planets',
    where: 'Tanoo IV and Tanoo V',
    gain: '+600K/day',
    facts: [
      { label: 'Make it on', value: 'Tanoo IV, with Oxygen from Tanoo V' },
      { label: 'Haul', value: '2,554 m³ of Oxygen a week' },
      { label: 'Instead of', value: 'Water on Tanoo IV' },
    ],
  },
  {
    typeId: 3693,
    name: 'Fertilizer',
    how: 'Buy some inputs',
    where: 'Tanoo II',
    gain: '+400K/day',
    facts: [
      { label: 'Make it on', value: 'Tanoo II' },
      { label: 'Buy', value: 'Bacteria at', place: JITA },
      { label: 'Instead of', value: 'Water on Tanoo II, so skip its Quick win' },
    ],
    warn: IDEAS.find((idea) => idea.typeId === 3693)?.warn?.full,
  },
];
