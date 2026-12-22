import type { DeadlineSeverity } from '@/engine/character/severity';
import { JOB_SLOT_CATEGORIES } from '@/engine/industry/jobSlots';
import { highlightHref } from '@/lib/highlightParam';
import type { Translate } from '@/lib/translate';
import { count } from './builderKit';
import { POOL_LABEL, type SlotRow } from './industryCharts';
import { smartGroups } from './smartGroups';
import type { SmartItem, SmartModel } from './types';

const W = 'overview.widgets.industry';
const S = `${W}.smart`;

export interface SmartJob {
  key: string;
  label: string;
  typeId: number;
  pilot: string | undefined;
  done: boolean;
  tone: DeadlineSeverity;
  when: string;
  progress: number | null;
  activity: string;
  place: string | undefined;
}

function jobItem(job: SmartJob): SmartItem {
  return {
    key: job.key,
    picture: { kind: 'item', typeId: job.typeId },
    name: job.label,
    detail: job.pilot ?? job.activity,
    facts: job.pilot === undefined ? [job.activity] : [job.pilot, job.activity],
    value: job.when,
    tone: job.tone,
    ...(!job.done && job.progress !== null && { bar: { share: job.progress, always: true } }),
    to: highlightHref('/industry', job.key),
  };
}

export function industrySmart(
  t: Translate,
  jobs: readonly SmartJob[],
  slots: readonly SlotRow[]
): SmartModel | undefined {
  const ready = jobs.filter((job) => job.done);
  const running = jobs.filter((job) => !job.done);
  const upNext = running[0];
  const free = t(`${W}.slotsFree`, { count: slots.reduce((sum, row) => sum + row.free, 0) });
  if (jobs.length === 0 && slots.length === 0) return undefined;
  const nextLine = upNext && t(`${W}.next`, { name: upNext.label, duration: upNext.when });
  const only = ready.length === 1 ? ready[0] : undefined;
  const lead =
    ready.length > 0
      ? {
          ...(only && { name: only.label, detail: only.pilot ?? only.activity }),
          pictures: ready.map((job) => ({ kind: 'item' as const, typeId: job.typeId })),
          state: only?.when ?? t('overview.board.jobsReady', { count: ready.length }),
          tone: 'warning' as const,
          next: nextLine ?? (slots.length > 0 ? free : undefined),
        }
      : upNext
        ? {
            pictures: [{ kind: 'item' as const, typeId: upNext.typeId }],
            name: upNext.label,
            state: upNext.when,
            tone: upNext.tone,
            detail: t(`${S}.nextToFinish`),
            next: [
              t('overview.board.industryRunning', { count: running.length }),
              slots.length > 0 && free,
            ]
              .filter(Boolean)
              .join(' · '),
          }
        : { pictures: [], state: free, tone: 'clear' as const, next: t(`${W}.empty`) };
  const named = jobs.some((job) => job.place !== undefined);
  return {
    layout: 'rows',
    lead,
    sections: [
      { key: 'ready', title: t(`${S}.ready`, { count: ready.length }), items: ready.map(jobItem) },
      { key: 'running', title: t(`${S}.finishing`), items: running.map(jobItem) },
    ].filter((section) => section.items.length > 0),
    ...(named && {
      groups: smartGroups(
        jobs,
        (job) => job.place,
        (job) => ({ title: job.place ?? t(`${S}.otherPlaces`) }),
        jobItem
      ),
    }),
    ...(slots.length > 0 && {
      figures: {
        title: t(`${S}.freeSlots`),
        items: JOB_SLOT_CATEGORIES.map((category) => ({
          label: t(POOL_LABEL[category]),
          value: t(`${S}.freeOf`, {
            free: count(slots.reduce((sum, row) => sum + row.pools[category].open, 0)),
            max: count(slots.reduce((sum, row) => sum + row.pools[category].max, 0)),
          }),
        })),
      },
    }),
  };
}
