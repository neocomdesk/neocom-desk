import type { ThinSales } from '@/engine/pi/salesCap';
import { formatVsMedianPct } from '@/features/market/format';
import { fixed1 } from '@/lib/fixedFormat';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact, formatIskCompactSigned } from '@/lib/isk';
import type { Translate } from '@/lib/translate';
import { customsRatePercent } from '../customsRate';
import { meetsGoal } from '../goalMet';
import type { ExcludedReason } from '../goalPlannerModel';
import type { CustomsSummary } from '../page/customsSummary';
import { eitherType, planetList, typeList, units, type PiNames } from '../piText';
import type { AddPlanetView } from './bestToBuildView';
import type { GoalBlocker, GoalFix, GoalRowView } from './makeProductView';
import type { GoalTables, NeedRow } from './goalTables';
import type { ImproveChange, ImproveView, KeptColony, MixChange } from './improveView';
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

export function afterLabel(
  t: Translate,
  { headline, quickWins }: Pick<ImproveView, 'headline' | 'quickWins'>
): string {
  if (headline.changeCount === 0) return t('piPlan.page.improve.afterWins');
  return quickWins.gainPerDay >= 1
    ? t('piPlan.page.improve.afterBoth')
    : t('piPlan.page.improve.after');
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

export const FACTORY_COUNT = {
  basic: 'piPlan.find.setupBasic',
  advanced: 'piPlan.find.setupAdvanced',
  highTech: 'piPlan.find.setupHighTech',
} as const;

export function mixHow(t: Translate, change: MixChange): string {
  const hauls = change.hauls.length > 0;
  const buys = change.buys.length > 0;
  return t(
    `piPlan.page.mix.${hauls && buys ? 'howBoth' : hauls ? 'howHaul' : buys ? 'howBuy' : 'howOne'}`
  );
}

export const uniqueTypes = (moves: readonly { typeId: number }[]): number[] => [
  ...new Set(moves.map((move) => move.typeId)),
];

export function thinSalesText(
  t: Translate,
  thin: ThinSales & { counted: boolean },
  regionName: string
): string {
  return t(thin.counted ? 'piPlan.page.salesCounted' : 'piPlan.page.sales', {
    plan: units(thin.planPerDay),
    region: regionName,
    trades: units(thin.tradesPerDay),
    counted: units(thin.countedPerDay),
  });
}

export function priceSpikeText(t: Translate, pct: number): string {
  return t('piPlan.page.spike', { pct: formatVsMedianPct(pct) });
}

export const givesUpText = (
  t: Translate,
  givesUp: NonNullable<AddPlanetView['givesUp']>,
  names: PiNames
): string =>
  t('piPlan.page.add.planetEarning', {
    planet: names.planet(givesUp.planetId),
    isk: isk(givesUp.perDay),
  });

export function addPlanetMeta(t: Translate, view: AddPlanetView, names: PiNames): string {
  const { givesUp, slots } = view;
  return [
    t('piPlan.make.slotsLabel', { used: slots.used, count: slots.allowed }),
    slots.assumed && t('piPlan.make.slotsAssumed'),
    slots.free === 0 &&
      givesUp &&
      t('piPlan.page.add.givesUp', { what: givesUpText(t, givesUp, names) }),
  ]
    .filter((part) => !!part)
    .join(' · ');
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

export const fixSends = (t: Translate, fix: GoalFix, names: PiNames): string[] =>
  fix.sends.map((send) =>
    t(send.todayPerDay >= 0.5 ? 'piPlan.page.goal.sendMore' : 'piPlan.page.goal.send', {
      units: units(send.newPerDay),
      item: names.type(send.typeId),
      planet: names.planet(send.fromPlanetId),
      today: units(send.todayPerDay),
    })
  );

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
      lines.push(t('piPlan.page.tables.bought', { hub: hubName }));
      break;
    default:
      break;
  }
  if (row.status === 'cannot-make' && row.blockers.length === 0) {
    lines.push(t('piPlan.page.goal.cannotMake'));
  }
  return lines;
}

export interface BlockerFact {
  key: string;
  label: string;
  lines: string[];
}

export function blockerFacts(t: Translate, row: GoalRowView, names: PiNames): BlockerFact[] {
  const facts = row.blockers.flatMap((blocker) => factsOfBlocker(t, blocker, names));
  return [...new Map(facts.map((fact) => [fact.key, fact])).values()];
}

function factsOfBlocker(t: Translate, blocker: GoalBlocker, names: PiNames): BlockerFact[] {
  const fact = (
    name: 'missing' | 'foundOn' | 'leftOut' | 'notMeasured' | 'rawFor' | 'factoryNeeds' | 'noRoom'
  ) => t(`piPlan.page.goal.fact.${name}`);
  switch (blocker.kind) {
    case 'missing-raw': {
      const { rawTypeIds, planetTypes, perRaw, switchedOffPlanetIds, unmeasuredPlanetIds } =
        blocker;
      return [
        { key: 'missing', label: fact('missing'), lines: [typeList(names, rawTypeIds)] },
        {
          key: 'found-on',
          label: fact('foundOn'),
          lines:
            planetTypes.length > 0
              ? [eitherType(t, planetTypes)]
              : perRaw.map((raw) =>
                  t('piPlan.page.goal.rawOn', {
                    item: names.type(raw.rawTypeId),
                    types: eitherType(t, raw.planetTypes),
                  })
                ),
        },
        {
          key: 'switched-off',
          label: fact('leftOut'),
          lines: switchedOffPlanetIds.map(names.planet),
        },
        {
          key: 'unmeasured',
          label: fact('notMeasured'),
          lines: unmeasuredPlanetIds.map(names.planet),
        },
      ].filter(({ lines }) => lines.length > 0);
    }
    case 'short-raw':
      return [
        {
          key: `short-raw-${blocker.p1TypeId}`,
          label: fact('rawFor'),
          lines: [
            t('piPlan.page.goal.rawForValue', {
              units: units(blocker.p1PerDay),
              item: names.type(blocker.p1TypeId),
            }),
          ],
        },
      ];
    case 'no-factory-host':
      return [
        {
          key: `host-${blocker.planetTypes.join('-')}`,
          label: fact('factoryNeeds'),
          lines: [eitherType(t, blocker.planetTypes)],
        },
      ];
    case 'host-over-budget':
      return [
        {
          key: `room-${blocker.planetId}`,
          label: fact('noRoom'),
          lines: [names.planet(blocker.planetId)],
        },
      ];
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
