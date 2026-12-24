import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { focusRingInsetClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { romanLevel } from '@/engine/projection';
import { cx } from '@/lib/cx';
import { SKILL_LEVELS } from './rowAnnouncer';

type LevelState = 'trained' | 'training' | 'planned' | 'adding' | 'open';

const CELL: Record<LevelState, string> = {
  trained: 'bg-accent text-bg',
  training: 'text-accent shadow-[inset_0_0_0_1px_var(--color-accent)]',
  planned: 'bg-accent/20 text-accent shadow-[inset_0_-2px_0_var(--color-accent)]',
  adding: 'bg-accent/50 text-text',
  open: 'text-text-dim',
};

const LABEL_KEY: Record<LevelState, string> = {
  trained: 'plans.levelTrained',
  training: 'plans.levelTraining',
  planned: 'plans.levelPlanned',
  adding: 'plans.levelAdding',
  open: 'plans.levelOpen',
};

export function LevelPicker({
  name,
  trained,
  training,
  planned,
  adding = 0,
  required,
  onPick,
}: {
  name: string;
  trained: number;
  training: number;
  planned: number;
  adding?: number;
  required?: number;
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
      {SKILL_LEVELS.map((level) => {
        const state: LevelState =
          level <= trained
            ? 'trained'
            : level <= training
              ? 'training'
              : level <= planned
                ? 'planned'
                : level <= adding
                  ? 'adding'
                  : 'open';
        const locked = state !== 'open' && state !== 'adding';
        return (
          <button
            key={level}
            type="button"
            aria-disabled={locked || undefined}
            aria-label={[
              t('plans.levelAria', {
                name,
                level: romanLevel(level),
                state: t(LABEL_KEY[state]),
              }),
              ...(required === level ? [t('plans.levelNeeded')] : []),
            ].join(', ')}
            onPointerEnter={() => setHover(locked ? 0 : level)}
            onClick={() => {
              if (!locked) onPick(level);
            }}
            className={cx(
              'relative h-9 flex-1 text-xs font-semibold tabular-nums sm:w-9 sm:flex-none md:h-7 md:w-8 touch:h-9 touch:w-9',
              !locked && interactiveClassName,
              focusRingInsetClassName,
              CELL[state],
              !locked && level <= hover && 'bg-accent/10 text-text'
            )}
          >
            {romanLevel(level)}
            {required === level && (
              <span
                aria-hidden="true"
                className={cx(
                  'absolute top-0 right-0 border-t-[7px] border-l-[7px] border-l-transparent',
                  state === 'trained' ? 'border-t-bg' : 'border-t-warning'
                )}
              />
            )}
          </button>
        );
      })}
    </span>
  );
}

export function LevelLegend({ picking = false }: { picking?: boolean }) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6875rem] text-text-dim">
      {(picking
        ? (['trained', 'training', 'planned', 'adding'] as const)
        : (['trained', 'training', 'planned'] as const)
      ).map((state) => (
        <span key={state} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cx('inline-block size-2.5 rounded-[1px]', CELL[state])}
          />
          {t(LABEL_KEY[state])}
        </span>
      ))}
      {picking && (
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="border-t-[7px] border-l-[7px] border-t-warning border-l-transparent"
          />
          {t('plans.levelNeeded')}
        </span>
      )}
    </span>
  );
}
