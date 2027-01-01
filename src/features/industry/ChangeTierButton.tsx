import { useTranslation } from 'react-i18next';
import { linkClassName, suggestionClassName } from './materialsTableStyle';

export function ChangeTierButton({
  name,
  compact = false,
  onClick,
}: {
  name: string;
  compact?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('industry.errands.changeTierFor', { material: name })}
      className={(compact ? suggestionClassName : linkClassName)('blueprint')}
      onClick={onClick}
    >
      {t('industry.errands.changeTier')}
    </button>
  );
}
