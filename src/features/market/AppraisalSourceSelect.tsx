import { useTranslation } from 'react-i18next';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui';

const APPRAISAL_SOURCES = ['paste', 'fittings'] as const;

export type AppraisalSource = (typeof APPRAISAL_SOURCES)[number];

export function AppraisalSourceSelect({
  source,
  onChange,
}: {
  source: AppraisalSource;
  onChange: (next: AppraisalSource) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select value={source} onValueChange={(next) => onChange(next as AppraisalSource)}>
      <SelectTrigger size="sm" aria-label={t('market.appraisal.source.label')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {APPRAISAL_SOURCES.map((option) => (
          <SelectItem key={option} value={option}>
            {t(`market.appraisal.source.${option}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
