import { useTranslation } from 'react-i18next';
import { LogoMark } from '@/components/ui';

export function StreamBrand() {
  const { t } = useTranslation();
  return (
    <p className="fixed top-0 right-(--stream-inset) flex h-(--stream-top) items-center gap-2 text-xl font-semibold tracking-wide text-text">
      <LogoMark className="size-7" />
      {t('app.name')}
    </p>
  );
}
