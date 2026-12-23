import { useState, type ReactNode } from 'react';
import { Checkbox, TypeIcon } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { LoadMeter } from '@/features/pi/DirectiveRow';
import { cx } from '@/lib/cx';
import { rebuildStages } from './piRedesignFixtures';

const STEP_ICON = {
  command: <Icon.PiCommandCenter className="size-5" />,
  factory: <Icon.PiFactory className="size-5" />,
};

function StepIcon({ icon }: { icon: number | keyof typeof STEP_ICON }): ReactNode {
  return typeof icon === 'number' ? (
    <TypeIcon typeId={icon} size={32} width={20} height={20} />
  ) : (
    STEP_ICON[icon]
  );
}

export function RebuildChecklist({
  planet,
  extractors,
  initialDone = [],
}: {
  planet: string;
  extractors: 1 | 2;
  initialDone?: readonly string[];
}) {
  const stages = rebuildStages(extractors);
  const total = stages.reduce((sum, stage) => sum + stage.steps.length, 0);
  const [done, setDone] = useState<readonly string[]>(initialDone);
  const finished = done.length === total;
  const next = stages.findIndex((stage) => stage.steps.some((step) => !done.includes(step.id)));
  const toggle = (id: string) =>
    setDone(done.includes(id) ? done.filter((each) => each !== id) : [...done, id]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" aria-live="polite">
        <span className={cx('tabular-nums', finished && 'text-success')}>
          {`${done.length} of ${total} done`}
        </span>
        <ProgressBar
          label="Steps done"
          decorative
          value={done.length}
          max={total}
          tone={finished ? 'success' : 'accent'}
          className="w-40"
        />
        <span className="text-text-dim">
          {finished ? `Open ${planet} in game again to update its figures.` : 'About 9 minutes'}
        </span>
      </div>
      <ol className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        {stages.map((stage, index) => {
          const left = stage.steps.filter((step) => !done.includes(step.id)).length;
          return (
            <li key={stage.title} className="min-w-0">
              <h3
                aria-current={index === next ? 'step' : undefined}
                className={cx(
                  'flex items-center gap-2 border-b pb-1.5 text-sm font-semibold',
                  index === next ? 'border-accent text-text' : 'border-line text-text-dim'
                )}
              >
                {left === 0 ? (
                  <Icon.Done className="size-4 text-success" aria-label="Done" />
                ) : (
                  <span className="tabular-nums">{index + 1}</span>
                )}
                {stage.title}
              </h3>
              <ul className="pt-1">
                {stage.steps.map((step) => {
                  const ticked = done.includes(step.id);
                  return (
                    <li key={step.id}>
                      <label className="flex min-h-9 cursor-pointer items-center gap-2 py-1 touch:min-h-11">
                        <Checkbox checked={ticked} onChange={() => toggle(step.id)} />
                        <span className="flex size-5 shrink-0 items-center justify-center text-text-dim">
                          <StepIcon icon={step.icon} />
                        </span>
                        <span
                          className={cx(
                            'min-w-0 flex-1 text-sm leading-tight',
                            ticked && 'text-text-dim line-through'
                          )}
                        >
                          {step.text}
                          <span className="block text-xs text-text-dim">{step.detail}</span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      <div className="grid max-w-xl items-center gap-x-6 gap-y-1 text-xs sm:grid-cols-[auto_1fr_1fr]">
        <span className="text-text-dim">Load after, at level 5</span>
        <LoadMeter label="CPU" used={41} budget={100} />
        <LoadMeter label="Power" used={82} budget={100} />
      </div>
    </div>
  );
}
