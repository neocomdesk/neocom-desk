import { useTranslation } from 'react-i18next';
import { FilterChip } from '@/components/ui';
import type { ControlSize } from '@/components/ui/controlStyles';
import { OrgLogo } from '@/features/entities';

export interface LogosSetting {
  on: boolean;
  onToggle: () => void;
  corporationId: number;
  allianceId: number | null;
}

export function LogosToggle({
  on,
  onToggle,
  corporationId,
  allianceId,
  size,
}: LogosSetting & { size: ControlSize }) {
  const { t } = useTranslation();
  return (
    <FilterChip
      label={t('fittings.ring.logos')}
      name={t('fittings.ring.showLogos')}
      tooltip={t('fittings.ring.showLogos')}
      icon={
        <span aria-hidden="true" className="flex gap-1">
          <OrgLogo kind="corporation" id={corporationId} size="sm" framed={false} />
          {allianceId !== null && (
            <OrgLogo kind="alliance" id={allianceId} size="sm" framed={false} />
          )}
        </span>
      }
      selected={on}
      onToggle={onToggle}
      size={size}
    />
  );
}
