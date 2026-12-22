import { spanProgress } from '@/engine/timeline';
import { formatCountdown } from '@/lib/duration';
import type { Translate } from '@/lib/translate';
import { activeSpan, notTrainingTone, queueEndText, type QueueFacts } from './trainingCharts';
import { UNKNOWN } from './builderKit';
import type { SmartItem, SmartModel } from './types';

const W = 'overview.widgets.training';
const S = `${W}.smart`;

const leftText = (atMs: number, now: number) => formatCountdown(Math.max(0, atMs - now) / 1000);

const idleReason = (t: Translate, facts: QueueFacts) =>
  t(facts.paused ? `${S}.queuePaused` : `${S}.queueEmpty`);

function pilotItem(t: Translate, facts: QueueFacts, now: number, alert: boolean): SmartItem {
  const picture = { kind: 'pilot' as const, characterId: Number(facts.key) };
  const base = { key: facts.key, picture, name: facts.name, tone: notTrainingTone(facts, alert) };
  if (facts.state === 'unknown')
    return { ...base, value: t(`${S}.signIn`), detail: t(`${S}.queueUnknown`) };
  if (facts.state === 'notTraining')
    return { ...base, value: t(`${W}.notTraining`), detail: idleReason(t, facts) };
  const span = activeSpan(facts);
  const then = facts.spans.filter((s) => span !== undefined && s.atMs > span.atMs);
  return {
    ...base,
    value: queueEndText(t, facts, now),
    note: t(`${S}.wholeQueue`),
    ...(span && {
      detail: span.label,
      facts: [span.label, t(`${S}.left`, { duration: leftText(span.atMs, now) })],
      ...(span.startMs !== undefined && { bar: { share: spanProgress(span, now).fraction } }),
      after:
        then.length > 0
          ? t(`${S}.then`, { skills: then.map((s) => s.label).join(', ') })
          : t(`${S}.nothingAfter`),
    }),
  };
}

export function rosterSmart(
  t: Translate,
  all: readonly QueueFacts[],
  now: number,
  alert: boolean,
  notes: string[]
): SmartModel | undefined {
  const items = all.map((facts) => pilotItem(t, facts, now, alert));
  const first = items[0];
  if (!first) return undefined;
  const idle = all.filter((facts) => facts.state === 'notTraining').length;
  const training = all.filter((facts) => facts.state === 'training');
  const shortest = training[0];
  const next =
    idle > 1
      ? t(`${S}.idleCount`, { count: idle })
      : idle === 1
        ? shortest &&
          t(`${W}.across.shortest`, {
            name: shortest.name,
            duration: queueEndText(t, shortest, now),
          })
        : t(`${W}.across.summary`, { count: training.length, total: all.length });
  return {
    layout: 'cards',
    lead: {
      pictures: [first.picture!],
      name: first.name,
      state: first.value,
      tone: first.tone,
      detail: all[0]!.state === 'training' ? t(`${S}.shortest`) : undefined,
      next,
    },
    sections: [{ key: 'pilots', items }],
    notes,
  };
}

export interface AcceleratorFacts {
  label: string;
  expiresAt: number;
  severity: SmartItem['tone'];
}

export function queueSmart(
  t: Translate,
  facts: QueueFacts,
  now: number,
  alert: boolean,
  characterId: number | null,
  accelerator: AcceleratorFacts | null
): SmartModel {
  const figures = accelerator
    ? {
        items: [
          {
            label: accelerator.label,
            value: leftText(accelerator.expiresAt, now),
            tone: accelerator.severity,
          },
        ],
      }
    : undefined;
  if (facts.active === null) {
    const unknown = facts.state === 'unknown';
    return {
      layout: 'rows',
      lead: {
        pictures: characterId === null ? [] : [{ kind: 'pilot', characterId }],
        name: unknown ? t(`${S}.queueUnknown`) : idleReason(t, facts),
        state: unknown ? UNKNOWN : t(`${W}.notTraining`),
        tone: notTrainingTone(facts, alert),
      },
      sections: [],
      figures,
    };
  }
  const span = activeSpan(facts);
  const live = facts.spans.filter((s) => s.atMs > now);
  const items = live.map((s): SmartItem => ({
    key: s.key,
    picture: { kind: 'item', typeId: s.skillId },
    info: { typeId: s.skillId },
    name: s.label,
    detail: t(s === span ? `${W}.now` : `${W}.next`),
    value: leftText(s.atMs, now),
    tone: 'clear',
    ...(s === span &&
      s.startMs !== undefined && {
        bar: { share: spanProgress(s, now).fraction, always: true },
      }),
  }));
  const following = live.length - (span ? 1 : 0);
  return {
    layout: 'rows',
    lead: {
      pictures: [{ kind: 'item', typeId: facts.active.skill_id }],
      name: span?.label ?? facts.name,
      state: span ? leftText(span.atMs, now) : t(`${W}.now`),
      tone: 'clear',
      next:
        following > 0 && facts.queueEnd !== null
          ? t(`${S}.queueEnds`, { duration: leftText(facts.queueEnd, now) })
          : t(`${S}.nothingAfter`),
    },
    sections: [{ key: 'queue', items }],
    figures,
  };
}
