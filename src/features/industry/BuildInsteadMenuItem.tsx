import { useTranslation } from 'react-i18next';
import { MenuItem } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { MakeOrBuy } from '@/engine/industry/makeOrBuy';
import { makeOrBuyReason } from './makeOrBuyText';
import type { KitSkillGate } from './materialsLayoutKit';
import { skillGateLabel } from './skillGateLabel';

export function BuildInsteadMenuItem({
  advice,
  remaining,
  gate,
  onSelect,
}: {
  advice: MakeOrBuy | undefined;
  remaining: number;
  gate: KitSkillGate | undefined;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  return (
    <MenuItem onSelect={onSelect}>
      <span className="flex max-w-64 flex-col">
        {t('industry.errands.buildInstead')}
        {advice && (
          <span className="text-[0.6875rem] text-text-dim">
            {makeOrBuyReason(advice, remaining, t)}
          </span>
        )}
        {gate && (
          <span className="flex items-center gap-1 text-[0.6875rem] text-warning">
            <Icon.Locked
              size={Icon.ICON_SIZE.sm}
              role="img"
              aria-label={t('industry.skillGateTooltipTitle')}
              className="shrink-0"
            />
            {skillGateLabel(t, gate.verdict, gate.nameForSkill)}
          </span>
        )}
      </span>
    </MenuItem>
  );
}
