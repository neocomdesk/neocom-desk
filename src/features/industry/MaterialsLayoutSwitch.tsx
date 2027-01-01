import { useTranslation } from 'react-i18next';
import { SegmentedControl } from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { MATERIALS_LAYOUTS, useMaterialsLayout, type MaterialsLayout } from './materialsLayout';

export function MaterialsLayoutSwitch() {
  const { t } = useTranslation();
  const layout = useMaterialsLayout((state) => state.value);
  const setLayout = useMaterialsLayout((state) => state.setValue);
  useHydratedStore(useMaterialsLayout);
  return (
    <SegmentedControl<MaterialsLayout>
      label={t('industry.layout.label')}
      size="sm"
      options={MATERIALS_LAYOUTS.map((value) => ({
        value,
        label: t(`industry.layout.views.${value}`),
      }))}
      value={layout}
      onChange={(next) => void setLayout(next)}
    />
  );
}
