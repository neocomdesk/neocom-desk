import { useTranslation } from 'react-i18next';
import { GlyphMark } from '@/components/ui/GlyphMark';
import * as Icon from '@/components/ui/icons';

export function BridgeAccessMark({ system }: { system: string }) {
  const { t } = useTranslation();
  return (
    <span className="pointer-events-auto inline-flex">
      <GlyphMark
        icon={Icon.Warn}
        label={t('travel.bridges.accessUnchecked', { system })}
        className="text-warning"
      />
    </span>
  );
}
