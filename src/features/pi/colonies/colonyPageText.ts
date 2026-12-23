import { utcDay, utcDaysBetween } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { eveTimeOfDay, eveWhen } from '@/lib/eveTime';
import { formatIskCompact } from '@/lib/isk';
import { formatList } from '@/lib/listFormat';
import type { Translate } from '@/lib/translate';
import type {
  ColoniesView,
  ColonyRowModel,
  ColonyStep,
  ExtractorFacts,
  ForecastLine,
  ForecastView,
  StepPart,
  TodoPart,
  Tone,
  Worth,
} from './coloniesView';
import type { PiNames } from '../piText';
import { hoursLabel } from './coloniesFormat';
import type { SupplyLine, SupplyRun } from './supplyRunModel';

export interface ColonyNames extends PiNames {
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
): { text: string; detail: string | null } {
  const { part } = step;
  const plain = todoClause(part, 'todo', names, t);
  switch (part.kind) {
    case 'restart':
      return { text: restartText(part, names, t), detail: null };
    case 'storage':
      return {
        text: t('piColonies.page.step.storage'),
        detail: part.full
          ? t('piColonies.page.when.storageFull')
          : t('piColonies.page.when.storageFills', { span: span(nowMs, part.atMs) }),
      };
    case 'remove-idle':
      return {
        text: plain,
        detail: t(step.optional ? 'piColonies.page.step.optional' : 'piColonies.page.step.noInput'),
      };
    case 'add-heads':
      return {
        text:
          part.resourceTypeId === null
            ? plain
            : t('piColonies.page.step.addHeads', {
                count: part.heads,
                product: names.type(part.resourceTypeId),
              }),
        detail: null,
      };
    case 'add-extractors':
      return { text: plain, detail: null };
    case 'add-factories':
      return {
        text: plain,
        detail:
          part.fromPlanetIds.length === 0
            ? null
            : t('piColonies.page.step.surplus', {
                planets: formatList(part.fromPlanetIds.map(names.planet)),
              }),
      };
  }
}

const STORE_KEY = {
  launchpad: 'piColonies.expanded.launchpad',
  storage: 'piColonies.forecast.storage',
  'command-center': 'piColonies.expanded.commandCenter',
} as const;

export interface StatusText {
  text: string;
  detail: string | null;
  tone: Tone;
}

const whenPart = (atMs: number, nowMs: number): string =>
  eveWhen(atMs, nowMs).replaceAll(' ', '\u00a0');

const joined = (...parts: (string | null)[]): string | null =>
  parts.filter((part) => part !== null).join(' · ') || null;

export function fillText(
  line: Extract<ForecastLine, { kind: 'fill' }>,
  nowMs: number,
  t: Translate
): StatusText & { name: string } {
  return {
    name: t(STORE_KEY[line.store]),
    text:
      line.atMs <= nowMs
        ? t('piColonies.forecast.fullNow')
        : t('piColonies.forecast.fullIn', { left: span(nowMs, line.atMs) }),
    detail: whenPart(line.atMs, nowMs),
    tone: line.tone,
  };
}

function factoryStatus(
  line: Extract<ForecastLine, { kind: 'factories' }>,
  nowMs: number,
  names: ColonyNames,
  t: Translate
): StatusText | null {
  const { atMs, missingTypeId, tone, stopMs } = line;
  if (atMs === null) {
    return stopMs !== null && stopMs <= nowMs
      ? null
      : { text: t('piColonies.page.forecast.fed'), detail: null, tone };
  }
  return {
    text:
      atMs <= nowMs
        ? t('piColonies.forecast.dryNow')
        : t('piColonies.forecast.dryIn', { left: span(nowMs, atMs) }),
    detail: joined(
      missingTypeId === null
        ? null
        : t('piColonies.page.forecast.needs', { input: names.type(missingTypeId) }),
      whenPart(atMs, nowMs)
    ),
    tone,
  };
}

export interface FactoryItem {
  key: number;
  typeId: number;
  name: string;
  status: StatusText | null;
}

export function factoryItems(
  { forecast, facts }: Pick<ColonyRowModel, 'forecast' | 'facts'>,
  nowMs: number,
  names: ColonyNames,
  t: Translate
): FactoryItem[] {
  const name = (typeId: number, count: number) =>
    count === 1
      ? names.type(typeId)
      : t('piShared.chain.typeCount', { count, type: names.type(typeId) });
  if (forecast.kind === 'lines') {
    return forecast.lines.flatMap((line) =>
      line.kind === 'factories'
        ? [
            {
              key: line.schematicId,
              typeId: line.typeId,
              name: name(line.typeId, line.count),
              status: factoryStatus(line, nowMs, names, t),
            },
          ]
        : []
    );
  }
  const fed = forecast.kind === 'quiet' && forecast.reason !== 'stopped';
  return facts.factories.map(({ typeId, count }) => ({
    key: typeId,
    typeId,
    name: name(typeId, count),
    status: fed ? { text: t('piColonies.page.forecast.fed'), detail: null, tone: 'dim' } : null,
  }));
}

export function storageRoom(forecast: ForecastView, t: Translate): string | null {
  if (forecast.kind !== 'quiet' || forecast.reason === 'stopped') return null;
  return t(
    forecast.reason === 'until-stop'
      ? 'piColonies.page.forecast.roomUntilStop'
      : 'piColonies.page.forecast.room'
  );
}

export function forecastProblem(forecast: ForecastView, t: Translate): string | null {
  if (forecast.kind !== 'none') return null;
  switch (forecast.reason) {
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

export function extractorStatus(
  { heads, stopMs, stopped, soon }: ExtractorFacts,
  nowMs: number,
  t: Translate
): StatusText {
  return {
    text:
      stopMs === null
        ? ''
        : stopped
          ? t('piColonies.page.facts.extractorStopped')
          : t('piColonies.page.when.stops', { span: span(nowMs, stopMs) }),
    detail: joined(
      t('piShared.heads', { count: heads }),
      stopMs === null ? null : whenPart(stopMs, nowMs)
    ),
    tone: stopped ? 'danger' : soon ? 'warning' : 'dim',
  };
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
