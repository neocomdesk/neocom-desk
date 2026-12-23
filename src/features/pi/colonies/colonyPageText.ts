import { utcDay, utcDaysBetween } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { eveTimeOfDay, eveWhen } from '@/lib/eveTime';
import { formatIskCompact } from '@/lib/isk';
import { formatList } from '@/lib/listFormat';
import type { Translate } from '@/lib/translate';
import type {
  ColoniesView,
  ColonyFacts,
  ColonyRowModel,
  ColonyStep,
  ForecastLine,
  ForecastView,
  StepPart,
  TodoPart,
  Tone,
  Worth,
} from './coloniesView';
import { hoursLabel } from './coloniesFormat';
import type { SupplyLine, SupplyRun } from './supplyRunModel';

export interface ColonyNames {
  planet: (planetId: number) => string;
  type: (typeId: number) => string;
  pilot: (characterId: number) => string;
}

export const TONE_CLASS: Record<Tone, string> = {
  danger: 'text-danger',
  warning: 'text-warning',
  dim: 'text-text-dim',
};

export interface TimedText {
  text: string;
  at: string | null;
}

const span = (fromMs: number, toMs: number) => hoursLabel((toMs - fromMs) / HOUR_MS);

export function headlineText(view: ColoniesView, nowMs: number, t: Translate): string {
  const { own, alts, altCharacters: pilots } = view.due;
  if (own > 0) {
    if (alts === 0) return t('piColonies.page.head.due', { count: own });
    return t(pilots === 1 ? 'piColonies.page.head.dueAlt' : 'piColonies.page.head.dueAlts', {
      count: own,
      alts,
      pilots,
    });
  }
  if (alts > 0) {
    return t(pilots === 1 ? 'piColonies.page.head.onlyAlt' : 'piColonies.page.head.onlyAlts', {
      count: alts,
      pilots,
    });
  }
  if (view.nextBlockedBy) return t('piColonies.page.head.unmeasured');
  if (!view.next) return t('piColonies.page.head.nothing');
  const { atMs } = view.next;
  const days = utcDaysBetween(utcDay(nowMs), utcDay(atMs));
  if (days > 1) return t('piColonies.page.head.until', { when: eveWhen(atMs, nowMs) });
  return t(days === 1 ? 'piColonies.page.head.untilTomorrow' : 'piColonies.page.head.untilToday', {
    time: eveTimeOfDay(atMs),
  });
}

export function whenText(row: ColonyRowModel, nowMs: number, t: Translate): TimedText {
  const { kind, atMs } = row.when;
  const at = atMs === null ? null : eveWhen(atMs, nowMs);
  const left = atMs === null ? '' : span(nowMs, atMs);
  switch (kind) {
    case 'stopped':
      return {
        text:
          atMs === null || atMs > nowMs
            ? t('piColonies.page.when.stopped')
            : t('piColonies.page.when.stoppedAgo', { span: span(atMs, nowMs) }),
        at,
      };
    case 'stops':
      return { text: t('piColonies.page.when.stops', { span: left }), at };
    case 'storage-full':
      return { text: t('piColonies.page.when.storageFull'), at };
    case 'storage-fills':
      return { text: t('piColonies.page.when.storageFills', { span: left }), at };
    case 'restart':
      return { text: t('piColonies.page.when.restart', { span: left }), at };
    case 'any-time':
      return { text: t('piColonies.page.when.anyTime'), at: null };
    case 'no-extractors':
      return { text: t('piColonies.noExtractors'), at: null };
    case 'unmeasured':
      return { text: t('piColonies.page.when.unmeasured'), at: null };
  }
}

export function worthText(worth: Worth, t: Translate): string {
  return t(worth.kind === 'adds' ? 'piColonies.page.worth.adds' : 'piColonies.page.worth.keeps', {
    isk: formatIskCompact(worth.perDay),
  });
}

function todoClause(part: TodoPart, place: 'todo' | 'next', names: ColonyNames, t: Translate) {
  const key = (name: string) => `piColonies.page.${place}.${name}`;
  switch (part.kind) {
    case 'restart':
      return part.extractors < part.total
        ? t(key('restartSome'), { count: part.extractors, total: part.total })
        : t(key('restart'), { count: part.extractors });
    case 'storage':
      return t(key('storage'));
    case 'remove-idle':
      return t(key('removeIdle'), { count: part.count });
    case 'idle-swap':
      return part.count === 1
        ? t(key('swapOne'), { count: part.heads })
        : t(key('swapMany'), { count: part.heads, factories: part.count });
    case 'add-heads':
      return t(key('addHeads'), { count: part.heads });
    case 'add-extractors':
      return t(key('addExtractors'), {
        count: part.count,
        product: names.type(part.resourceTypeId),
      });
    case 'add-factories': {
      const product = names.type(part.productTypeId);
      if (part.existing === 1 && part.count === 1) return t(key('second'), { product });
      return t(key(part.existing > 0 ? 'moreFactories' : 'addFactories'), {
        count: part.count,
        product,
      });
    }
  }
}

export function todoText(
  parts: readonly TodoPart[],
  names: ColonyNames,
  t: Translate
): string | null {
  if (parts.length === 0) return null;
  const clauses = parts.map((part, i) => todoClause(part, i === 0 ? 'todo' : 'next', names, t));
  return clauses.reduceRight((rest, first) => t('piColonies.page.todo.join', { first, rest }));
}

function restartText(
  part: Extract<StepPart, { kind: 'restart' }>,
  names: ColonyNames,
  t: Translate
) {
  if (part.resourceTypeIds.length === 0) return todoClause(part, 'todo', names, t);
  const product = formatList(part.resourceTypeIds.map(names.type));
  return part.extractors === 2 && part.total === 2 && part.resourceTypeIds.length === 1
    ? t('piColonies.page.step.restartBoth', { product })
    : t('piColonies.page.step.restart', { count: part.extractors, product });
}

export function stepText(
  step: ColonyStep,
  nowMs: number,
  names: ColonyNames,
  t: Translate
): string {
  const { part } = step;
  switch (part.kind) {
    case 'restart':
      return restartText(part, names, t);
    case 'storage':
      return part.full
        ? t('piColonies.page.step.storageFull')
        : t('piColonies.page.step.storageFills', { span: span(nowMs, part.atMs) });
    case 'remove-idle':
      return t(
        step.optional ? 'piColonies.page.step.optionalIdle' : 'piColonies.page.step.removeIdle',
        {
          count: part.count,
        }
      );
    case 'add-heads':
      return part.resourceTypeId === null
        ? todoClause(part, 'todo', names, t)
        : t('piColonies.page.step.addHeads', {
            count: part.heads,
            product: names.type(part.resourceTypeId),
          });
    case 'add-extractors':
      return todoClause(part, 'todo', names, t);
    case 'add-factories': {
      if (part.fromPlanetIds.length === 0) return todoClause(part, 'todo', names, t);
      const values = {
        product: names.type(part.productTypeId),
        planets: formatList(part.fromPlanetIds.map(names.planet)),
      };
      return part.existing === 1 && part.count === 1
        ? t('piColonies.page.step.secondFrom', values)
        : t('piColonies.page.step.factoriesFrom', { ...values, count: part.count });
    }
  }
}

const STORE_KEY = {
  launchpad: 'piColonies.expanded.launchpad',
  storage: 'piColonies.forecast.storage',
  'command-center': 'piColonies.expanded.commandCenter',
} as const;

export function forecastLineText(
  line: ForecastLine,
  nowMs: number,
  names: ColonyNames,
  t: Translate
): TimedText & { name: string } {
  const { atMs } = line;
  const at = atMs === null ? null : eveWhen(atMs, nowMs);
  const left = atMs === null ? '' : span(nowMs, atMs);
  if (line.kind === 'fill') {
    return {
      name: t(STORE_KEY[line.store]),
      text:
        line.atMs <= nowMs
          ? t('piColonies.forecast.fullNow')
          : t('piColonies.forecast.fullIn', { left }),
      at,
    };
  }
  const name = t('piColonies.forecast.factories', {
    count: line.count,
    product: names.type(line.typeId),
  });
  if (atMs === null) {
    return {
      name,
      text: t(line.untilStop ? 'piColonies.forecast.fedUntilStop' : 'piColonies.forecast.fed'),
      at,
    };
  }
  const dry = atMs <= nowMs;
  if (line.missingTypeId === null) {
    return {
      name,
      text: dry ? t('piColonies.forecast.dryNow') : t('piColonies.forecast.dryIn', { left }),
      at,
    };
  }
  return {
    name,
    text: t(dry ? 'piColonies.page.forecast.ranDry' : 'piColonies.page.forecast.runsDry', {
      input: names.type(line.missingTypeId),
      span: left,
    }),
    at,
  };
}

export function forecastNote(
  forecast: Exclude<ForecastView, { kind: 'lines' }>,
  nowMs: number,
  t: Translate
): string {
  switch (forecast.reason) {
    case 'until-stop':
      return t('piColonies.forecast.quietUntilStop', {
        left: span(nowMs, forecast.stopMs ?? nowMs),
      });
    case 'stopped':
      return t('piColonies.forecast.quietStopped');
    case 'no-extractors':
      return t('piColonies.forecast.quiet');
    case 'no-detail':
      return t('pi.noPinsHint');
    case 'too-old':
      return t('piColonies.page.forecast.tooOld');
    case 'out-of-step':
      return t('piColonies.page.forecast.outOfStep');
    case 'unreadable':
      return t('piColonies.page.forecast.unreadable');
  }
}

export function extractorFact(
  facts: NonNullable<ColonyFacts['extractors']>,
  nowMs: number,
  names: ColonyNames,
  t: Translate
): string {
  const { count, resourceTypeIds, headsEach, heads, stopMs, stopped } = facts;
  const listed =
    resourceTypeIds.length > 0
      ? formatList(resourceTypeIds.map(names.type))
      : t('pi.unknownProduct');
  const products =
    count > 1 && resourceTypeIds.length !== count
      ? t('piColonies.page.facts.several', { count, products: listed })
      : listed;
  const what =
    count === 1
      ? t('piColonies.page.facts.heads', { products, count: heads })
      : headsEach !== null
        ? t('piColonies.page.facts.headsEach', { products, count: headsEach })
        : t('piColonies.page.facts.headsTotal', { products, count: heads });
  if (stopped === count) return t('piColonies.page.facts.stopped', { what });
  if (stopped > 0) return t('piColonies.page.facts.someStopped', { what, stopped, total: count });
  return stopMs === null
    ? what
    : t('piColonies.page.facts.stops', { what, count, when: eveWhen(stopMs, nowMs) });
}

export function factoriesFact(
  factories: ColonyFacts['factories'],
  names: ColonyNames,
  t: Translate
): string {
  return factories
    .map(({ typeId, count }) =>
      t('piColonies.page.facts.making', { count, product: names.type(typeId) })
    )
    .reduceRight((rest, first) => t('piColonies.page.todo.join', { first, rest }));
}

export function commandCenterFact(load: ColonyFacts['commandCenter'], t: Translate): string {
  if (load.cpu === null || load.power === null) {
    return t('piColonies.page.facts.loadUnknown', { level: load.ccLevel });
  }
  return t('piColonies.page.facts.load', {
    level: load.ccLevel,
    cpu: Math.round(load.cpu * 100),
    power: Math.round(load.power * 100),
  });
}

export function ageLines(row: ColonyRowModel, nowMs: number, t: Translate): string[] {
  const { openedAtMs, fetchedAtMs } = row;
  return [
    ...(openedAtMs === null ? [] : [t('piColonies.page.opened', { age: span(openedAtMs, nowMs) })]),
    ...(fetchedAtMs !== null && nowMs - fetchedAtMs >= DAY_MS
      ? [t('piColonies.page.loadedAgo', { age: span(fetchedAtMs, nowMs) })]
      : []),
  ];
}

export function supplyPlannedText(
  planned: SupplyRun['planned'],
  names: ColonyNames,
  t: Translate
): string | undefined {
  if (planned.length === 0) return undefined;
  const [first] = planned;
  return planned.length === 1 && first.count === 1 && first.existing === 1
    ? t('piColonies.page.supply.withSecond', { product: names.type(first.productTypeId) })
    : t('piColonies.page.supply.withPlanned');
}

export function supplyLastsText(line: SupplyLine, nowMs: number, t: Translate): TimedText | null {
  const { runsOutAtMs } = line;
  if (runsOutAtMs === null) return null;
  return {
    text:
      runsOutAtMs <= nowMs
        ? t('piColonies.page.supply.ranOut', { span: span(runsOutAtMs, nowMs) })
        : t('piColonies.page.supply.lasts', { span: span(nowMs, runsOutAtMs) }),
    at: eveWhen(runsOutAtMs, nowMs),
  };
}
