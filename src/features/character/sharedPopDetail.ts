import type { RowDetailModel } from '@/features/overview/widgets/data/types';
import { appUrl } from '@/features/share/shareStore';
import { makeShortLink } from '@/features/survey/shortStartLink';
import { startLinkPath } from '@/features/survey/startLink';
import { HOUR_MS, formatAge } from '@/lib/age';
import { formatDuration } from '@/lib/duration';
import { formatCalendarTimestamp, formatWeekdayTimestamp } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import {
  sharedPopMiningState,
  sharedPopShownAtMs,
  sharedPopShownKey,
  sharedPopTitle,
  type SharedPopEntry,
  type SharedPopTimePref,
} from './calendarSharedPops';

export function sharedPopStartLink(entry: SharedPopEntry): string {
  const { pop } = entry;
  return startLinkPath(
    {
      place: {
        id: pop.structureId,
        name: pop.refineryName ?? entry.moonName ?? '',
        kind: 'structure',
      },
      payee: { id: pop.corporationId, name: '' },
      rate: pop.ratePct,
      notes: '',
    },
    pop.id
  );
}

export const SHARED_POP_STALE_MS = 12 * HOUR_MS;

type Footnote = NonNullable<RowDetailModel['footnotes']>[number];

function syncedNote(syncedAt: number | null, nowMs: number, t: Translate): Footnote | null {
  if (syncedAt === null) return null;
  const ageMs = Math.max(0, nowMs - syncedAt);
  const age = formatAge(ageMs, t);
  return ageMs > SHARED_POP_STALE_MS
    ? { text: t('calendar.sharedPop.syncedStale', { age }), tone: 'warning' }
    : { text: t('calendar.sharedPop.synced', { age }) };
}

const POP_TIME_KEY = {
  ready: 'calendar.sharedPop.popTime.ready',
  'auto-fracture': 'calendar.sharedPop.popTime.autoFracture',
} as const;

const COUNTDOWN_KEY = {
  ready: 'calendar.sharedPop.readyIn',
  autoFracture: 'calendar.sharedPop.autoFracturesIn',
} as const;

function oreList(entry: SharedPopEntry, t: Translate): Pick<RowDetailModel, 'list'> {
  const share = (percent: number) => {
    const value = Math.max(1, Math.round(percent));
    return { value, label: t('calendar.sharedPop.orePercent', { percent: value }) };
  };
  if (entry.ore !== null && entry.ore.length > 0) {
    const total = entry.ore.reduce((sum, line) => sum + line.quantity, 0);
    return {
      list: {
        title: t('calendar.sharedPop.ore'),
        items: entry.ore.map((line) => ({
          key: line.name,
          text: line.name,
          typeId: line.typeId,
          value: t('calendar.sharedPop.units', { count: line.quantity }),
          ...(total > 0 ? { share: share((line.quantity / total) * 100) } : {}),
        })),
      },
    };
  }
  const surveyOres = entry.survey?.ores ?? [];
  if (surveyOres.length === 0) return {};
  return {
    list: {
      title: t('calendar.sharedPop.oreFromSurvey'),
      items: surveyOres.map((o) => ({
        key: o.name,
        text: o.name,
        value: '',
        share: share(o.percent),
      })),
    },
  };
}

function miningFacts(
  entry: SharedPopEntry,
  popped: boolean,
  t: Translate,
  zone: string | undefined
): RowDetailModel['facts'] {
  const { pop, survey } = entry;
  const facts: RowDetailModel['facts'] = [];
  if (pop.fullyMined) {
    facts.push({
      label: t('calendar.sharedPop.mining'),
      value: t('calendar.sharedPop.fullyMinedBy', {
        name: pop.fullyMined.byName,
        date: formatCalendarTimestamp(new Date(Date.parse(pop.fullyMined.at)), zone),
      }),
    });
  } else if (popped && sharedPopMiningState(entry) === 'likelyMinedOut') {
    facts.push({
      label: t('calendar.sharedPop.mining'),
      value: t('calendar.sharedPop.likelyMinedOut'),
    });
  } else if (popped && !survey?.finished) {
    facts.push({
      label: t('calendar.sharedPop.mining'),
      value: t('calendar.sharedPop.notMarkedFullyMined'),
    });
  }
  if (survey) {
    facts.push({
      label: t('calendar.sharedPop.survey'),
      value: survey.finished
        ? t('calendar.sharedPop.surveyFinished')
        : t('calendar.sharedPop.surveyLeft', { percent: survey.percentLeft }),
    });
  }
  return facts;
}

export function sharedPopDetail(
  entry: SharedPopEntry,
  nowMs: number,
  t: Translate,
  zone: string | undefined,
  pref: SharedPopTimePref = 'asShared'
): RowDetailModel {
  const { pop } = entry;
  const popAtMs = sharedPopShownAtMs(pop, pref);
  const popped = nowMs >= popAtMs;
  const autoMs = pop.autoFractureAt === undefined ? NaN : Date.parse(pop.autoFractureAt);
  const fractured = pop.fractured || nowMs >= autoMs;
  const { readyAt, autoFractureAt } = pop;
  const bothTimes =
    !fractured &&
    readyAt !== undefined &&
    autoFractureAt !== undefined &&
    readyAt !== autoFractureAt
      ? { ready: readyAt, auto: autoFractureAt }
      : null;
  const fullyMined = sharedPopMiningState(entry) === 'fullyMined';
  const synced = syncedNote(pop.syncedAt, nowMs, t);
  const title = sharedPopTitle(entry);
  const shown = sharedPopShownKey(pop, pref);
  const shownLabel = t(POP_TIME_KEY[shown === 'ready' ? 'ready' : 'auto-fracture']);
  const at = (ms: number) => formatWeekdayTimestamp(new Date(ms), zone);
  const facts: RowDetailModel['facts'] = [
    ...(bothTimes
      ? [
          { label: t(POP_TIME_KEY.ready), value: at(Date.parse(bothTimes.ready)) },
          { label: t(POP_TIME_KEY['auto-fracture']), value: at(Date.parse(bothTimes.auto)) },
        ]
      : [{ label: shownLabel, value: at(popAtMs) }]),
    { label: t('calendar.sharedPop.expires'), value: at(Date.parse(pop.expiresAt)) },
    ...miningFacts(entry, popped, t, zone),
  ];
  const list = oreList(entry, t);
  if (list.list === undefined && pop.oreShared === true)
    facts.push({ label: t('calendar.sharedPop.ore'), value: t('calendar.sharedPop.oreUnknown') });
  return {
    title,
    ...(entry.moonName === null || entry.moonName === title ? {} : { subtitle: entry.moonName }),
    status: {
      text: fullyMined
        ? t('calendar.sharedPop.fullyMined')
        : popped || fractured
          ? t(
              fractured || shown === 'autoFracture'
                ? 'calendar.sharedPop.fractured'
                : 'calendar.sharedPop.arrived'
            )
          : t(COUNTDOWN_KEY[shown], {
              duration: formatDuration((popAtMs - nowMs) / 1000),
            }),
    },
    ...(pop.notes.trim() === '' ? {} : { notes: pop.notes }),
    facts,
    factsAs: 'rows',
    ...list,
    footnotes: [
      {
        text: t('calendar.sharedPop.taxLine', {
          rate: pop.ratePct,
          name: entry.corporation.name,
        }),
      },
      ...(synced ? [synced] : []),
    ],
    ...(pop.solarSystemId === null
      ? {}
      : {
          place: {
            systemId: pop.solarSystemId,
            structureId: pop.structureId,
            name: title,
          },
        }),
    ...surveyLinks(entry, fullyMined, t),
  };
}

function surveyLinks(
  entry: SharedPopEntry,
  fullyMined: boolean,
  t: Translate
): Pick<RowDetailModel, 'link' | 'copy'> {
  const { pop } = entry;
  const start = { label: t('calendar.sharedPop.startSurvey'), to: sharedPopStartLink(entry) };
  const copy = {
    label: t('calendar.sharedPop.copyStartLink'),
    text: () => makeShortLink(start.to).catch(() => appUrl(start.to)),
  };
  if (pop.surveyId) {
    const open = { label: t('calendar.sharedPop.openSurvey'), to: `/s/${pop.surveyId}` };
    return fullyMined
      ? { link: open }
      : {
          copy,
          link: {
            ...open,
            more: {
              menuLabel: t('calendar.sharedPop.moreSurvey'),
              label: t('calendar.sharedPop.startNewSurvey'),
              to: start.to,
            },
          },
        };
  }
  return fullyMined ? {} : { link: start, copy };
}
