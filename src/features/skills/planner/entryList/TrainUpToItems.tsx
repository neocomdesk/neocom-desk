import { useTranslation } from 'react-i18next';
import { MenuItem, MenuLabel, MenuSeparator } from '@/components/ui';
import { romanLevel } from '@/engine/projection';
import { formatCountdown } from '@/lib/duration';
import type { SkillLevels } from '../planEditor/useSkillLevels';

export function TrainUpToItems({
  skillTypeID,
  levels,
}: {
  skillTypeID: number;
  levels: SkillLevels;
}) {
  const { t } = useTranslation();
  const options = levels.higherLevels(skillTypeID);
  if (options.length === 0) return null;
  return (
    <>
      <MenuLabel>{t('plans.trainUpTo')}</MenuLabel>
      {options.map((level) => (
        <MenuItem key={level} onSelect={() => levels.add(skillTypeID, level)}>
          <span className="flex w-full justify-between gap-6 tabular-nums">
            <span className="font-semibold">{romanLevel(level)}</span>
            <span className="text-text-dim">
              +{formatCountdown(levels.addedSeconds(skillTypeID, level))}
            </span>
          </span>
        </MenuItem>
      ))}
      <MenuSeparator />
    </>
  );
}
