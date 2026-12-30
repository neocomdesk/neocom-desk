import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui';
import type { IconButtonSize } from '@/components/ui/iconButtonClassName';
import { OrgLogo, type OrgKind } from '@/features/entities';
import { cx } from '@/lib/cx';

export interface LogoChoice {
  kind: OrgKind;
  id: number;
  on: boolean;
}

export interface LogosSetting {
  choices: readonly LogoChoice[];
  onToggle: (choice: LogoChoice) => void;
}

const LABEL_KEY: Record<OrgKind, string> = {
  corporation: 'fittings.ring.showCorporationLogo',
  alliance: 'fittings.ring.showAllianceLogo',
};

export function LogosToggle({ choices, onToggle, size }: LogosSetting & { size: IconButtonSize }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('fittings.ring.logos')} className="flex items-center">
      <span aria-hidden="true" className="mr-2 text-xs text-text-dim">
        {t('fittings.ring.logos')}
      </span>
      {choices.map((choice, index) => (
        <IconButton
          key={choice.kind}
          icon={
            <OrgLogo
              kind={choice.kind}
              id={choice.id}
              size="sm"
              framed={false}
              className={cx(!choice.on && 'opacity-65 grayscale')}
            />
          }
          label={t(LABEL_KEY[choice.kind])}
          pressed={choice.on}
          size={size}
          className={cx(
            'relative aria-pressed:z-10 focus-visible:z-20',
            index > 0 && '-ml-px rounded-l-none',
            index < choices.length - 1 && 'rounded-r-none'
          )}
          onClick={() => onToggle(choice)}
        />
      ))}
    </div>
  );
}
