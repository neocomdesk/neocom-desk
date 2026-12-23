import type { ThinSales } from '@/engine/pi/salesCap';
import { formatVsMedianPct } from '@/features/market/format';
import { fixed1 } from '@/lib/fixedFormat';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import { formatList } from '@/lib/listFormat';
import type { Translate } from '@/lib/translate';
import { customsRatePercent } from '../customsRate';
import type { setupParts } from '../findBestHowTo';
import { meetsGoal } from '../goalMet';
import type { ExcludedReason } from '../goalPlannerModel';
import type { CustomsSummary } from '../page/customsSummary';
import { eitherType, planetList, typeList, units, type PiNames } from '../piText';
import type { AddPlanetRow, AddPlanetView } from './bestToBuildView';
import type { GoalBlocker, GoalFix, GoalRowView } from './makeProductView';
import type { GoalTables, NeedRow } from './goalTables';
import type { ImproveChange, ImproveView, KeptColony, MixChange, MixView } from './improveView';
import type { RebuildItem } from './rebuildChecklist';

export const isk = (value: number): string => formatIskCompact(value);

const signedUnits = (value: number): string => {
  const rounded = Math.round(value);
  return `${rounded > 0 ? '+' : rounded < 0 ? '\u2212' : ''}${formatCount(Math.abs(rounded))}`;
};

export const perDayText = (t: Translate, value: number): string =>
  t('piPlan.page.perDay', { isk: isk(value) });

export const gainText = (t: Translate, value: number): string =>
  t('piPlan.page.perDay', { isk: formatIskCompactSigned(value) });

export const morePerDayText = (t: Translate, value: number): string =>
  t('piPlan.page.mix.more', { isk: formatIskCompactSigned(value) });

export function savedText(t: Translate, m3PerWeek: number): string {
  return t('piPlan.page.improve.haulChange', { m3: signedUnits(-m3PerWeek) });
}

export function headlineKey({
  headline,
  quickWins,
}: Pick<ImproveView, 'headline' | 'quickWins'>): 'now' | 'withWins' | 'withChanges' | 'withBoth' {
  const { changeCount, todayPerDay, afterPerDay } = headline;
  if (afterPerDay === null || todayPerDay === null || afterPerDay <= todayPerDay) return 'now';
  if (changeCount === 0) return 'withWins';
  return quickWins.gainPerDay >= 1 ? 'withBoth' : 'withChanges';
}

export function changeFigure(t: Translate, change: ImproveChange, byHaul: boolean): string {
  return byHaul && change.savesM3PerWeek !== null
    ? savedText(t, change.savesM3PerWeek)
    : gainText(t, change.gainPerDay);
}

export function alternativeText(
  t: Translate,
  alternative: NonNullable<ImproveChange['alternative']>,
  byHaul: boolean
): string {
  const { gainPerDay, savesM3PerWeek, sameBuildings } = alternative;
  const figure =
    byHaul && savesM3PerWeek !== null ? savedText(t, savesM3PerWeek) : gainText(t, gainPerDay);
  return sameBuildings ? t('piPlan.page.improve.altSame', { figure }) : figure;
}

export function iskEffectText(t: Translate, change: ImproveChange): string {
  return t('piPlan.page.improve.iskEffect', { isk: formatIskCompactSigned(change.gainPerDay) });
}

export function keptReason(t: Translate, colony: KeptColony): string {
  return colony.measured
    ? t(`piPlan.make.rebuild.keepReason.${colony.reason}`)
    : t(`piPlan.page.improve.unmeasured.${colony.reason}`);
}

export function tripsText(t: Translate, m3: number, tripsPerWeek: number): string {
  return t('piPlan.page.improve.tripValue', {
    m3: units(m3),
    count: tripsPerWeek,
    trips: Number.isInteger(tripsPerWeek) ? String(tripsPerWeek) : fixed1(tripsPerWeek),
  });
}

export const haulRhythm = (t: Translate, days: number): string =>
  days === 1
    ? t('piPlan.page.improve.haulDaily')
    : t('piPlan.page.improve.haulEvery', { count: days });

export const quickWinsText = (t: Translate, gainPerDay: number): string =>
  gainPerDay >= 1
    ? t('piPlan.page.improve.quickWins', { isk: formatIskCompactSigned(gainPerDay) })
    : t('piPlan.page.improve.quickWinsPlain');

export interface StepText {
  text: string;
  detail: string;
  iconTypeId: number | null;
}

export function stepText(
  t: Translate,
  item: RebuildItem,
  names: PiNames,
  extractors: { today: number; movedBefore: number }
): StepText {
  switch (item.kind) {
    case 'command-center':
      return {
        text: t('piPlan.find.pinCommandCenter'),
        detail: t('piPlan.page.step.level', { from: item.fromLevel, to: item.toLevel }),
        iconTypeId: null,
      };
    case 'remove':
      return {
        text: t(`piPlan.page.step.remove.${item.pin}`, { count: item.count }),
        detail:
          item.typeIds.length === 0
            ? ''
            : t(
                item.pin === 'extractorControlUnit'
                  ? 'piPlan.page.step.onlyOn'
                  : 'piPlan.page.step.onlyMaking',
                { count: item.count, products: typeList(names, item.typeIds) }
              ),
        iconTypeId: null,
      };
    case 'move-extractor':
      return {
        text: names.type(item.typeId),
        detail: moveText(t, item.count, extractors),
        iconTypeId: item.typeId,
      };
    case 'add-extractor':
      return {
        text: names.type(item.typeId),
        detail:
          extractors.today === 1 && item.count === 1
            ? t('piPlan.page.step.addSecond')
            : t('piPlan.page.step.addExtractors', { count: item.count }),
        iconTypeId: item.typeId,
      };
    case 'place':
      return {
        text: t(`piPlan.page.step.place.${item.pin}`, { count: item.count }),
        detail: t('piPlan.page.step.forNewSetup'),
        iconTypeId: null,
      };
    case 'factory':
      return {
        text: names.type(item.typeId),
        detail: t(FACTORY_COUNT[item.facility], { count: item.count }),
        iconTypeId: item.typeId,
      };
    case 'route':
      return {
        text: typeList(names, item.typeIds),
        detail:
          item.toTypeId === null
            ? t('piPlan.page.step.toLaunchpad')
            : t('piPlan.page.step.toFactory', { product: names.type(item.toTypeId) }),
        iconTypeId: item.typeIds[0] ?? null,
      };
  }
}

function moveText(
  t: Translate,
  count: number,
  { today, movedBefore }: { today: number; movedBefore: number }
): string {
  if (today === 1) return t('piPlan.page.step.moveOnly');
  if (count === 1 && movedBefore === 0) return t('piPlan.page.step.moveFirst');
  if (count === 1 && movedBefore === 1) return t('piPlan.page.step.moveSecond');
  return t('piPlan.page.step.moveExtractors', { count });
}

const FACTORY_COUNT = {
  basic: 'piPlan.find.setupBasic',
  advanced: 'piPlan.find.setupAdvanced',
  highTech: 'piPlan.find.setupHighTech',
} as const;

export function setupText(t: Translate, parts: ReturnType<typeof setupParts>): string {
  const lines = [
    { key: 'piPlan.find.setupExtractors', count: parts.extractors },
    { key: FACTORY_COUNT.basic, count: parts.basic },
    { key: FACTORY_COUNT.advanced, count: parts.advanced },
    { key: FACTORY_COUNT.highTech, count: parts.highTech },
  ];
  return formatList(
    lines.filter((line) => line.count > 0).map((line) => t(line.key, { count: line.count }))
  );
}

export function mixIntro(t: Translate, mix: MixView): string {
  const hauls = mix.changes.some((change) => change.hauls.length > 0);
  const buys = mix.changes.some((change) => change.buys.length > 0);
  const key = hauls && buys ? 'introBoth' : hauls ? 'introHaul' : buys ? 'introBuy' : 'intro';
  return t(`piPlan.page.mix.${key}`, { isk: isk(mix.totalPerDay) });
}

export function mixHow(t: Translate, change: MixChange): string {
  const hauls = change.hauls.length > 0;
  const buys = change.buys.length > 0;
  return t(
    `piPlan.page.mix.${hauls && buys ? 'howBoth' : hauls ? 'howHaul' : buys ? 'howBuy' : 'howOne'}`
  );
}

export function mixMakeOn(t: Translate, change: MixChange, names: PiNames): string {
  const planet = names.planet(change.hostId);
  const inputs = change.hauls.flatMap((move) =>
    move.from !== 'hub' && move.to === change.hostId
      ? [
          t('piPlan.page.itemFrom', {
            item: names.type(move.typeId),
            planet: names.planet(move.from),
          }),
        ]
      : []
  );
  return inputs.length === 0
    ? planet
    : t('piPlan.page.mix.onWith', { planet, inputs: formatList([...new Set(inputs)]) });
}

export const uniqueTypes = (moves: readonly { typeId: number }[]): number[] => [
  ...new Set(moves.map((move) => move.typeId)),
];

export function insteadOfText(
  t: Translate,
  change: MixChange,
  replaced: MixChange['insteadOf'][number],
  names: PiNames
): string {
  const planet = names.planet(replaced.planetId);
  const skips = change.skipsQuickWinsOf.includes(replaced.planetId);
  return t(skips ? 'piPlan.page.mix.insteadSkip' : 'piPlan.page.mix.instead', {
    planet,
    products: typeList(names, replaced.typeIds),
  });
}

export function thinSalesText(
  t: Translate,
  thin: ThinSales & { counted: boolean },
  regionName: string
): string {
  return t(thin.counted ? 'piPlan.page.salesCounted' : 'piPlan.page.sales', {
    plan: units(thin.planPerDay),
    region: regionName,
    trades: units(thin.tradesPerDay),
    pct: Math.round((thin.planPerDay / thin.tradesPerDay) * 100),
    counted: units(thin.countedPerDay),
  });
}

export function priceSpikeText(t: Translate, pct: number): string {
  return t('piPlan.page.spike', { pct: formatVsMedianPct(pct) });
}

export function addPlanetIntro(t: Translate, view: AddPlanetView, names: PiNames): string {
  const { givesUp, slots } = view;
  return [
    t('piPlan.page.add.intro'),
    slots.free > 0
      ? t('piPlan.page.add.freeSlots', { count: slots.free })
      : givesUp
        ? t('piPlan.page.add.givesUp', {
            planet: names.planet(givesUp.planetId),
            isk: isk(givesUp.perDay),
          })
        : '',
    slots.assumed ? t('piPlan.make.slotsAssumed') : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function addPlanetNote(t: Translate, row: AddPlanetRow, names: PiNames): string {
  if (row.unlocks.length === 0) return t('piPlan.page.add.nothingNew');
  return row.best
    ? t('piPlan.page.add.newProducts', {
        count: row.unlocks.length,
        product: names.type(row.best.typeId),
      })
    : t('piPlan.page.add.newUnpriced', { count: row.unlocks.length });
}

export function slotsText(
  t: Translate,
  view: AddPlanetView,
  names: PiNames,
  priced: boolean
): string {
  const { slots, givesUp } = view;
  if (slots.free > 0) return t('piPlan.page.add.panelFree', { count: slots.free });
  return givesUp && priced
    ? t('piPlan.page.add.panelFull', {
        count: slots.allowed,
        planet: names.planet(givesUp.planetId),
        isk: isk(givesUp.perDay),
      })
    : t('piPlan.page.add.panelFullUnknown', { count: slots.allowed });
}

export const amountText = (t: Translate, row: GoalRowView): string =>
  row.goalPerDay > 0
    ? t('piPlan.page.goal.amount', { made: units(row.madePerDay), goal: units(row.goalPerDay) })
    : t('piPlan.page.goal.setAmount');

export function fixText(t: Translate, fix: GoalFix, names: PiNames): string {
  const values = { product: names.type(fix.productTypeId), planet: names.planet(fix.planetId) };
  return fix.existing === 1 && fix.factories === 1
    ? t('piPlan.page.goal.second', values)
    : t(fix.existing > 0 ? 'piPlan.page.goal.more' : 'piPlan.page.goal.first', {
        ...values,
        count: fix.factories,
      });
}

export function fixDetail(t: Translate, fix: GoalFix, names: PiNames): string {
  return [
    t('piPlan.page.goal.hasRoom', { planet: names.planet(fix.planetId) }),
    ...fix.sends.map((send) =>
      t(send.todayPerDay >= 0.5 ? 'piPlan.page.goal.sendMore' : 'piPlan.page.goal.send', {
        units: units(send.newPerDay),
        item: names.type(send.typeId),
        planet: names.planet(send.fromPlanetId),
        today: units(send.todayPerDay),
      })
    ),
  ].join(' ');
}

export const leavesShortText = (
  t: Translate,
  short: GoalFix['leavesShort'][number],
  names: PiNames
): string =>
  t('piPlan.page.goal.leavesShort', {
    product: names.type(short.typeId),
    units: units(short.perDay),
  });

export function restartLine(t: Translate, row: GoalRowView, names: PiNames): string | null {
  if (row.stoppedPlanetIds.length === 0 || row.status === 'no-goal') return null;
  return t('piPlan.page.goal.restart', {
    planets: planetList(names, row.stoppedPlanetIds),
    units: units(row.runningPerDay),
  });
}

export function goalLines(
  t: Translate,
  row: GoalRowView,
  names: PiNames,
  hubName: string
): string[] {
  const lines: string[] = [];
  switch (row.status) {
    case 'covered':
      lines.push(
        !meetsGoal(row.todayPerDay, row.goalPerDay) && row.fixes.some((fix) => fix.planned)
          ? t('piPlan.page.goal.coveredPlanned')
          : t('piPlan.page.goal.covered', { planets: planetList(names, row.makerPlanetIds) })
      );
      break;
    case 'fix-short':
      if (row.most) {
        lines.push(
          t(
            row.most.limit === 'room' ? 'piPlan.page.goal.mostRoom' : 'piPlan.page.goal.mostSupply',
            { units: units(row.most.perDay) }
          )
        );
      }
      break;
    case 'rebuild':
      lines.push(t('piPlan.page.goal.rebuild'));
      break;
    case 'crowded':
      lines.push(t('piPlan.page.goal.crowded'));
      break;
    case 'too-many':
      lines.push(
        row.soloPerDay !== null
          ? t('piPlan.page.goal.tooMany', { units: units(row.soloPerDay) })
          : t('piPlan.page.goal.tooManyUnknown')
      );
      break;
    case 'bought':
      lines.push(t('piPlan.page.goal.bought', { hub: hubName }));
      break;
    default:
      break;
  }
  const blockers = row.blockers.flatMap((blocker) => blockerLines(t, blocker, names));
  if (row.status === 'cannot-make' && blockers.length === 0) {
    lines.push(t('piPlan.page.goal.cannotMake'));
  }
  return [...lines, ...new Set(blockers)];
}

function blockerLines(t: Translate, blocker: GoalBlocker, names: PiNames): string[] {
  switch (blocker.kind) {
    case 'missing-raw': {
      const { rawTypeIds, planetTypes, perRaw, switchedOffPlanetIds, unmeasuredPlanetIds } =
        blocker;
      const count = rawTypeIds.length;
      const missing = t('piPlan.page.goal.missing', { count, items: typeList(names, rawTypeIds) });
      const where =
        planetTypes.length > 0
          ? [
              t(count === 2 ? 'piPlan.page.goal.hasBoth' : 'piPlan.page.goal.hasAll', {
                count,
                types: eitherType(t, planetTypes),
              }),
            ]
          : perRaw.map((raw) =>
              t('piPlan.page.goal.rawNeeds', {
                item: names.type(raw.rawTypeId),
                types: eitherType(t, raw.planetTypes),
              })
            );
      return [
        [missing, ...where].join(' '),
        ...(switchedOffPlanetIds.length > 0
          ? [
              t('piPlan.page.goal.switchedOff', {
                count: switchedOffPlanetIds.length,
                planets: planetList(names, switchedOffPlanetIds),
              }),
            ]
          : []),
        ...(unmeasuredPlanetIds.length > 0
          ? [
              t('piPlan.page.goal.unmeasured', {
                count: unmeasuredPlanetIds.length,
                planets: planetList(names, unmeasuredPlanetIds),
              }),
            ]
          : []),
      ];
    }
    case 'short-raw':
      return [
        t('piPlan.page.goal.shortRaw', {
          units: units(blocker.p1PerDay),
          item: names.type(blocker.p1TypeId),
        }),
      ];
    case 'no-factory-host':
      return [t('piPlan.page.goal.noHost', { types: eitherType(t, blocker.planetTypes) })];
    case 'host-over-budget':
      return [t('piPlan.page.goal.noRoom', { planet: names.planet(blocker.planetId) })];
  }
}

export function customsText(t: Translate, customs: CustomsSummary): string {
  if (customs.rate === null) {
    return t(customs.assumed ? 'piPlan.page.customs.mixedAssumed' : 'piPlan.page.customs.mixed');
  }
  return t(customs.assumed ? 'piPlan.page.customs.rateAssumed' : 'piPlan.page.customs.rate', {
    percent: customsRatePercent(customs.rate),
  });
}

export function needSource(t: Translate, row: NeedRow, names: PiNames, hubName: string): string {
  if (row.bought) return t('piPlan.page.tables.bought', { hub: hubName });
  if (row.planetIds.length === 0) return t('piPlan.page.tables.notMade');
  const planets = planetList(names, row.planetIds);
  return row.tier === 0 ? t('piPlan.page.tables.extracted', { planets }) : planets;
}

export function basisText(t: Translate, tables: Pick<GoalTables, 'basis' | 'perDay'>): string {
  return t(`piPlan.page.tables.basisText.${tables.basis}`, { units: units(tables.perDay) });
}

type RouteState = 'pending' | 'none' | 'sameSystem' | 'routed';

export function legRouteState(jumps: number | null, pending: boolean): RouteState {
  if (pending) return 'pending';
  if (jumps === null) return 'none';
  return jumps === 0 ? 'sameSystem' : 'routed';
}

const EXCLUDED_KEY = {
  'no-detail': 'piPlan.colonyExcludedNoDetail',
  'no-planet-type': 'piPlan.colonyExcludedNoPlanetType',
  'no-link-cost': 'piPlan.colonyExcludedNoLinkCost',
} as const satisfies Record<ExcludedReason, string>;

export const excludedText = (t: Translate, reason: ExcludedReason): string =>
  t(EXCLUDED_KEY[reason]);
