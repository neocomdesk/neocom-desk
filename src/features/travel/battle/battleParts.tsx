import { useTranslation } from 'react-i18next';
import { cx } from '@/lib/cx';
import { SIDE_LETTERS, sideFill } from './sideStyle';

export type NameOf = (id: number) => string;

export function SideMark({ side }: { side: number | undefined }) {
  const { t } = useTranslation();
  const letter = side === undefined ? undefined : SIDE_LETTERS[side];
  return (
    <span
      role="img"
      aria-label={
        letter === undefined ? t('travel.battle.others') : t('travel.battle.side', { side: letter })
      }
      className={cx(
        'grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold text-accent-contrast',
        sideFill(side)
      )}
    >
      {letter}
    </span>
  );
}
