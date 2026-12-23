import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { cx } from '@/lib/cx';
import type { PiPinKind } from '@/sde/types';
import { LoadMeter } from '../DirectiveRow';
import { togglePlanned as toggleId } from '../plannedFactory';
import { usePlanTicks } from '../planTicksPref';
import type { ImproveChange } from './improveView';
import type { PlanNames } from './planPage';
import { stepText } from './planPageText';
import { Art } from './planParts';
import type { RebuildItem } from './rebuildChecklist';

const PIN_ICON: Record<PiPinKind, typeof Icon.PiFactory> = {
  extractorControlUnit: Icon.PiFactory,
  basic: Icon.PiFactory,
  advanced: Icon.PiFactory,
  highTech: Icon.PiFactory,
  storage: Icon.Container,
  launchpad: Icon.PiLaunchpad,
};

function StepIcon({ item, typeId }: { item: RebuildItem; typeId: number | null }) {
  if (typeId !== null) return <Art typeId={typeId} size={20} />;
  const Glyph =
    item.kind === 'remove' || item.kind === 'place' ? PIN_ICON[item.pin] : Icon.PiCommandCenter;
  return <Glyph className="size-5" aria-hidden="true" />;
}

export function RebuildSteps({ change, names }: { change: ImproveChange; names: PlanNames }) {
  const { t } = useTranslation();
  const ticked = usePlanTicks((state) => state.value);
  const setTicked = usePlanTicks((state) => state.setValue);
  const { stages, tickIds, loadAfter } = change;
  const done = new Set(tickIds.filter((id) => ticked.includes(id)));
  const total = tickIds.length;
  const finished = done.size === total;
  const next = stages.findIndex((stage) => stage.items.some((item) => !done.has(item.id)));
  const moves = stages.flatMap((stage) =>
    stage.items.flatMap((item) => (item.kind === 'move-extractor' ? [item] : []))
  );
  const movedBefore = (id: string) => {
    const at = moves.findIndex((move) => move.id === id);
    return moves.slice(0, Math.max(0, at)).reduce((sum, move) => sum + move.count, 0);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-live="polite">
        <span className={cx('tabular-nums', finished && 'text-success')}>
          {t('piPlan.page.step.progress', { done: done.size, total })}
        </span>
        <ProgressBar
          label={t('piPlan.page.step.progressLabel')}
          decorative
          value={done.size}
          max={total}
          tone={finished ? 'success' : 'accent'}
          className="w-40"
        />
        <span className="text-text-dim">
          {finished
            ? t('piPlan.page.step.finished', { planet: names.planet(change.planetId) })
            : t('piPlan.page.step.minutes', { count: change.minutes })}
        </span>
      </div>
      <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map(({ stage, items }, index) => (
          <li key={stage} className="min-w-0">
            <h3
              aria-current={index === next ? 'step' : undefined}
              className={cx(
                'flex items-center gap-2 border-b pb-1.5 text-sm font-semibold',
                index === next ? 'border-accent text-text' : 'border-line text-text-dim'
              )}
            >
              {items.every((item) => done.has(item.id)) ? (
                <Icon.Done
                  className="size-4 text-success"
                  aria-label={t('piPlan.page.step.stageDone')}
                />
              ) : (
                <span className="tabular-nums">{index + 1}</span>
              )}
              {t(`piPlan.page.stage.${stage}`)}
            </h3>
            <ul className="pt-1">
              {items.map((item) => {
                const isDone = done.has(item.id);
                const { text, detail, iconTypeId } = stepText(t, item, names, {
                  today: change.extractorsToday,
                  movedBefore: movedBefore(item.id),
                });
                return (
                  <li key={item.id}>
                    <label className="flex min-h-9 cursor-pointer items-center gap-2 py-1 touch:min-h-11">
                      <Checkbox
                        checked={isDone}
                        onChange={() => void setTicked(toggleId(ticked, item.id))}
                      />
                      <span className="flex size-5 shrink-0 items-center justify-center text-text-dim">
                        <StepIcon item={item} typeId={iconTypeId} />
                      </span>
                      <span
                        className={cx(
                          'min-w-0 flex-1 text-sm leading-tight',
                          isDone && 'text-text-dim line-through'
                        )}
                      >
                        {text} <span className="block text-xs text-text-dim">{detail}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      {loadAfter && (
        <div className="grid max-w-xl items-center gap-x-6 gap-y-1 text-xs sm:grid-cols-[auto_1fr_1fr]">
          <span className="text-text-dim">
            {t('piPlan.page.improve.loadAfter', { level: loadAfter.level })}
          </span>
          <LoadMeter label={t('piPlan.find.cpu')} used={loadAfter.cpuPercent} budget={100} />
          <LoadMeter label={t('piPlan.find.power')} used={loadAfter.powerPercent} budget={100} />
        </div>
      )}
    </div>
  );
}
