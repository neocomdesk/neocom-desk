import { useTranslation } from 'react-i18next';
import { CaretToggle } from '@/components/ui';

export function RunCaret({
  name,
  expanded,
  onToggle,
}: {
  name: string;
  expanded: boolean | undefined;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  if (expanded === undefined) {
    return <span aria-hidden="true" className="w-9 shrink-0 md:w-6 touch:w-9" />;
  }
  return (
    <CaretToggle
      dense
      expanded={expanded}
      label={t('plans.levelsToggle', { name })}
      onClick={onToggle}
    />
  );
}
