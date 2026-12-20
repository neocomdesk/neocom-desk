import { useTranslation } from 'react-i18next';
import { GlyphMark } from '@/components/ui/GlyphMark';
import * as Icon from '@/components/ui/icons';

export function UnknownTaxMark() {
  const { t } = useTranslation();
  return (
    <GlyphMark icon={Icon.Warn} label={t('industry.unknownFacilityTax')} className="text-warning" />
  );
}
