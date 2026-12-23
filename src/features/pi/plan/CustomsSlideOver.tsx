import { useRef, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { SlideOver } from '@/components/ui';
import { CustomsPanel } from './CustomsPanel';

export function CustomsSlideOver({
  onClose,
  ...panel
}: Omit<ComponentProps<typeof CustomsPanel>, 'firstRateRef'> & { onClose: () => void }) {
  const { t } = useTranslation();
  const firstRate = useRef<HTMLInputElement>(null);
  return (
    <SlideOver
      open
      onClose={onClose}
      title={t('piPlan.page.customs.title')}
      initialFocusRef={firstRate}
    >
      <CustomsPanel firstRateRef={firstRate} {...panel} />
    </SlideOver>
  );
}
