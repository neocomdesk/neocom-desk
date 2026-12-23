import { overviewLayoutSetting } from '../../../../../e2e/support/authSeed';
import { utcDay } from '../../../../../src/engine/localDay';
import { DAY_MS, HOUR_MS } from '../../../../../src/lib/age';
import { mix } from '../../../sandbox/gen';
import { ARDEN, CORPORATION, MIRA, TOBIN } from '../../world/cast';
import { T } from '../../world/catalog';
import { worldNow } from '../../world/clock';
import { industryJobs, mining } from '../../world/industry';
import { BALANCES, walletBooks } from '../../world/wallet';
import { DEFAULT_OVERVIEW } from '../../world/world';
import { perfPilots, type PerfPilot } from '../perf/roster';

const ALT_NAMES = [
  'Sable Orrin',
  'Kestrel Vane',
  'Ilya Draskov',
  'Nadia Quill',
  'Torvald Hask',
  'Wren Achura',
  'Cassius Merrow',
  'Oona Fairweather',
  'Dax Pellerin',
  'Lyra Montclair',
  'Corwin Ashgrove',
  'Bartholomew Featherstonehaugh',
  'Bartholomew Featherstone',
  'Miner Alt One',
  'Miner Alt Two',
  'Miner Alt Three',
  'Miner Alt Four',
  'PI Farm 01',
  'PI Farm 02',
  'PI Farm 03',
  'Jita Trade Mule',
];

export const ALTS: PerfPilot[] = perfPilots(ALT_NAMES.length).map((pilot, index) => ({
  ...pilot,
  name: ALT_NAMES[index],
}));

export interface Member {
  id: number;
  name: string;
  ownerHash: string;
  templateId: number;
}

export const VETERAN: Member[] = [
  { ...ARDEN, templateId: ARDEN.id },
  { ...MIRA, templateId: MIRA.id },
  { ...TOBIN, templateId: TOBIN.id },
  ...ALTS.map(({ id, name, ownerHash, templateId }) => ({ id, name, ownerHash, templateId })),
];

export const NEWBIE: Member = {
  id: 90_300_001,
  name: 'Fresh Capsuleer',
  ownerHash: 'PERSONA-NEW',
  templateId: 0,
};

const MONTH = 30 * DAY_MS;
const shift = (date: string, months: number) =>
  new Date(Date.parse(date) - months * MONTH).toISOString().replace('.000Z', 'Z');

function yearOf<Row extends { date: string }>(
  rows: readonly Row[],
  renumber: (row: Row, offset: number) => Row
): Row[] {
  return Array.from({ length: 12 }, (_, month) =>
    rows.map((row) => renumber({ ...row, date: shift(row.date, month) }, month * 10_000_000))
  ).flat();
}

export function walletRows() {
  const journal: object[] = [];
  const transactions: object[] = [];
  const coverage: object[] = [];
  const now = worldNow();
  for (const member of VETERAN) {
    const books = walletBooks(member.templateId);
    for (const row of yearOf(books.journal, (entry, by) => ({ ...entry, id: entry.id - by })))
      journal.push({ ...row, characterId: member.id });
    for (const row of yearOf(books.transactions, (entry, by) => ({
      ...entry,
      transaction_id: entry.transaction_id - by,
      journal_ref_id: entry.journal_ref_id - by,
    })))
      transactions.push({ ...row, characterId: member.id });
    for (const kind of ['journal', 'transactions'])
      coverage.push({
        characterId: member.id,
        kind,
        windows: [[now - 365 * DAY_MS, now]],
        archivedAt: now,
      });
  }
  return { journal, transactions, coverage };
}

export function netWorthRows() {
  return VETERAN.flatMap((member, index) =>
    Array.from({ length: 365 }, (_, back) => {
      const day = utcDay(worldNow() - back * DAY_MS);
      const growth = 1 - back / 520;
      const wobble = 1 + (mix(back * 3 + index) - 500) / 9_000;
      return {
        id: `${member.id}:${day}`,
        characterId: member.id,
        day,
        wallet: Math.round(BALANCES[member.templateId] * growth * wobble),
        assetValue: Math.round((6_400_000_000 / (index + 1)) * growth * wobble),
        escrow: 21_000_000,
        sellStock: 410_000_000,
        hubId: 'jita',
        updatedAt: worldNow() - back * DAY_MS,
      };
    })
  );
}

export function miningRows() {
  const template = mining(MIRA.id) as {
    date: string;
    quantity: number;
    solar_system_id: number;
    type_id: number;
  }[];
  return VETERAN.filter((m) => m.templateId === MIRA.id || m.name.startsWith('Miner')).map(
    (member) => ({
      characterId: member.id,
      fetchedAt: worldNow(),
      rows: Array.from({ length: 12 }, (_, month) =>
        template.map((row) => ({
          ...row,
          date: utcDay(Date.parse(row.date) - month * MONTH),
        }))
      ).flat(),
    })
  );
}

export function jobHistoryRows() {
  return VETERAN.filter((m) => m.templateId !== TOBIN.id).map((member) => ({
    characterId: member.id,
    fetchedAt: worldNow(),
    jobs: Array.from({ length: 36 }, (_, step) =>
      industryJobs(MIRA.id)
        .slice(7)
        .map((job, index) => ({
          ...job,
          job_id: member.id * 10 + step * 100 + index,
          status: 'delivered',
          start_date: new Date(Date.parse(job.start_date) - step * 10 * DAY_MS).toISOString(),
          end_date: new Date(Date.parse(job.end_date) - step * 10 * DAY_MS).toISOString(),
        }))
    ).flat(),
  }));
}

const PRODUCTS: [string, number, number][] = [
  ['Hurricane', 24703, T.hurricane],
  ['Rifter', 691, T.rifter],
  ['Retriever', 17479, T.retriever],
  ['Large Shield Extender II', 3842, T.largeShieldExtenderII],
  ['Nanite Repair Paste', 28669, T.nanitePaste],
  ['Cap Booster 400', 11288, T.capBooster400],
  ['Hornet II', 2467, T.hornetII],
  ['Hobgoblin II', 2457, T.hobgoblinII],
  ['Drake', 24699, T.drake],
  ['Inertial Stabilizers II', 1406, T.inertialStabilizersII],
];

export function buildPlanRows() {
  return Array.from({ length: 28 }, (_, index) => {
    const [name, blueprint] = PRODUCTS[index % PRODUCTS.length];
    const owner = VETERAN[index % 4 === 3 ? 1 : 0];
    return {
      id: `plan-${index}`,
      characterId: owner.id,
      name:
        index < 10
          ? name
          : `${name} batch ${index}${index % 9 === 0 ? ' for the alliance doctrine restock, spring deployment' : ''}`,
      blueprintTypeID: blueprint,
      runs: 1 + (index % 7) * 10,
      me: 10,
      te: 20,
      facility: 'npcStation',
      security: 'high',
      hubId: 'jita',
      buildSystemId: 30001376,
      buildSystemName: 'Nourvukaiken',
      updatedAt: worldNow() - index * 9 * DAY_MS,
    };
  });
}

export function productionRunRows() {
  return Array.from({ length: 140 }, (_, index) => {
    const [, , product] = PRODUCTS[index % PRODUCTS.length];
    const quantity = 5 + (index % 9) * 5;
    const materialCost = 180_000 * quantity * (1 + (index % 5));
    const at = worldNow() - index * 2.6 * DAY_MS;
    return {
      id: `run-${index}`,
      characterId: ARDEN.id,
      buildPlanId: `plan-${index % 28}`,
      productTypeID: product,
      quantity,
      materialCost,
      jobFee: materialCost * 0.03,
      totalCost: materialCost * 1.03,
      loggedAt: at,
      updatedAt: at,
    };
  });
}

export function skillPlanRows() {
  return Array.from({ length: 14 }, (_, index) => ({
    id: `sp-${index}`,
    characterId: VETERAN[index % 3 === 0 ? 0 : 1].id,
    name:
      [
        'Marauders V',
        'Capital industry',
        'T2 logistics doctrine and everything the alliance fit needs',
        'Jump Freighters',
        'Perfect PI',
        'Rorqual',
        'Sniper Nag',
      ][index % 7] + (index > 6 ? ` ${index}` : ''),
    entries: [
      { skillTypeID: 3354, targetLevel: 5 },
      { skillTypeID: 20533, targetLevel: 4 },
      { skillTypeID: 3456, targetLevel: 5 },
      { skillTypeID: 28667, targetLevel: 4 },
      { skillTypeID: 24568, targetLevel: 4 },
      { skillTypeID: 20530, targetLevel: 3 },
    ].slice(index % 3),
    remapCount: 0,
    updatedAt: worldNow() - index * 20 * DAY_MS,
  }));
}

const EVENTS: [string, string, (name: string) => string][] = [
  [
    'industryJobComplete',
    'Industry job complete',
    (n) => `${n}: Hurricane manufacturing is ready to deliver.`,
  ],
  ['marketOrderUndercut', 'Market order undercut', (n) => `${n}'s Drake sell order was undercut.`],
  [
    'planetaryExtractorExpiring',
    'Extractor expiring',
    (n) => `${n}'s extractor on Nourvukaiken IV expires soon.`,
  ],
  ['skillQueueEnding', 'Skill queue ending', (n) => `${n}'s skill queue runs out in 5 hours.`],
  ['newMail', 'New mail', (n) => `${n} has new mail from Aria Vance.`],
  ['marketOrderFilled', 'Order filled', (n) => `${n}'s Hobgoblin II order filled.`],
];

export function feedRows() {
  return Array.from({ length: 320 }, (_, index) => {
    const [eventId, title, body] = EVENTS[mix(index) % EVENTS.length];
    const member = VETERAN[mix(index * 7) % VETERAN.length];
    const firedAt = worldNow() - index * 1.7 * HOUR_MS;
    return {
      id: `feed-${index}`,
      characterId: member.id,
      eventId,
      title,
      body: body(member.name),
      firedAt,
      ...(index > 60 ? { dismissedAt: firedAt + HOUR_MS } : {}),
    };
  });
}

export function quickbarRows() {
  return [
    {
      id: 'qb',
      characterId: ARDEN.id,
      items: PRODUCTS.map(([name, , typeId]) => ({ typeId, name })),
      updatedAt: worldNow(),
    },
  ];
}

export function miningTaxRows() {
  const payees = ['Halcyon Moon Office', 'Northern Lantern Renters', 'Rook Ladder'].map(
    (name, index) => ({
      id: `payee-${index}`,
      characterId: ARDEN.id,
      name,
      defaultTaxPct: 10 + index * 5,
      hubId: 'jita',
      updatedAt: worldNow(),
    })
  );
  const assignments = Array.from({ length: 150 }, (_, index) => {
    const value = 24_000_000 + mix(index) * 90_000;
    const payee = index % 3;
    return {
      id: `mt-${index}`,
      characterId: MIRA.id,
      date: utcDay(worldNow() - Math.floor(index * 2.4) * DAY_MS),
      solarSystemId: 30001376,
      payeeId: `payee-${payee}`,
      oreLines: [{ typeId: T.veldspar, quantity: 40_000 + index * 100 }],
      taxPct: 10 + payee * 5,
      estimatedValue: value,
      taxOwed: Math.round((value * (10 + payee * 5)) / 100),
      status: index > 12 ? 'paid' : 'outstanding',
      ...(index > 12 ? { paidAt: worldNow() - index * 2 * DAY_MS } : {}),
      updatedAt: worldNow() - index * DAY_MS,
    };
  });
  return { payees, assignments };
}

export const VETERAN_SETTINGS = [
  { key: 'sync.defaultCharacterFilter', value: 'all' },
  {
    key: 'overviewGroups',
    value: {
      groups: [
        { id: 'g1', name: 'Mains', characterIds: VETERAN.slice(0, 3).map((m) => m.id) },
        {
          id: 'g2',
          name: 'Miners',
          characterIds: VETERAN.filter((m) => m.name.startsWith('Miner')).map((m) => m.id),
        },
        {
          id: 'g3',
          name: 'PI farm',
          characterIds: VETERAN.filter((m) => m.name.startsWith('PI')).map((m) => m.id),
        },
      ],
      updatedAt: 1,
    },
  },
  overviewLayoutSetting(DEFAULT_OVERVIEW),
];

export const CORP_ID = CORPORATION.id;
