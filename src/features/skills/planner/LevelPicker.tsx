import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRingInsetClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { romanLevel } from '@/engine/projection';
import { cx } from '@/lib/cx';

const LEVELS = [1, 2, 3, 4, 5] as const;

type LevelState = 'trained' | 'training' | 'planned' | 'open';

const CELL: Record<LevelState, string> = {
  trained: 'bg-accent text-bg',
  training:
    'text-accent bg-[repeating-linear-gradient(135deg,color-mix(in_srgb,var(--color-accent)_45%,transparent)_0_3px,transparent_3px_6px)]',
  planned: 'bg-accent/20 text-accent shadow-[inset_0_-2px_0_var(--color-accent)]',
  open: 'text-text-dim',
};

const LABEL_KEY: Record<LevelState, string> = {
  trained: 'plans.levelTrained',
  training: 'plans.levelTraining',
  planned: 'plans.levelPlanned',
  open: 'plans.levelOpen',
};

export function LevelPicker({
  name,
  trained,
  training,
  planned,
  onPick,
}: {
  name: string;
  trained: number;
  training: number;
  planned: number;
  onPick: (level: number) => void;
}) {
  const { t } = useTranslation();
  const [hover, setHover] = useState(0);
  return (
    <span
      role="group"
      aria-label={t('plans.levelGroup', { name })}
      className="flex w-full shrink-0 divide-x divide-line overflow-hidden rounded-xs border border-line-bright sm:w-auto"
      onPointerLeave={() => setHover(0)}
    >
      {LEVELS.map((level) => {
        const state: LevelState =
          level <= trained
            ? 'trained'
            : level <= training
              ? 'training'
              : level <= planned
                ? 'planned'
                : 'open';
        const locked = state !== 'open';
        return (
          <button
            key={level}
            type="button"
            aria-disabled={locked || undefined}
            aria-label={t('plans.levelAria', {
              name,
              level: romanLevel(level),
              state: t(LABEL_KEY[state]),
            })}
            onPointerEnter={() => setHover(locked ? 0 : level)}
            onClick={() => {
              if (!locked) onPick(level);
            }}
            className={cx(
              'h-9 flex-1 text-xs font-semibold tabular-nums sm:w-9 sm:flex-none md:h-7 md:w-8 touch:h-9 touch:w-9',
              !locked && interactiveClassName,
              focusRingInsetClassName,
              CELL[state],
              !locked && level <= hover && 'bg-accent/10 text-text'
            )}
          >
            {romanLevel(level)}
          </button>
        );
      })}
    </span>
  );
}

export function LevelLegend() {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-text-dim">
      {(['trained', 'training', 'planned'] as const).map((state) => (
        <span key={state} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cx('inline-block size-2.5 rounded-[1px]', CELL[state])}
          />
          {t(LABEL_KEY[state])}
        </span>
      ))}
    </span>
  );
}
