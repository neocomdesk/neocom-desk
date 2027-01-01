import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Checkbox, TextInput } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { SP_EXTRACTION_CHUNK_SP } from '@/engine/skills/spExtraction';
import {
  useSpExtractionMonitoringEnabled,
  useSpExtractionThresholdSp,
  useSpFarmCharacters,
} from '@/features/character/spExtractionSettings';

export function SpExtractionMonitoring() {
  const { t } = useTranslation();
  const thresholdId = useId();
  const enabled = useSpExtractionMonitoringEnabled((state) => state.value);
  const setEnabled = useSpExtractionMonitoringEnabled((state) => state.setValue);
  const threshold = useSpExtractionThresholdSp((state) => state.value);
  const setThreshold = useSpExtractionThresholdSp((state) => state.setValue);
  const spFarm = useSpFarmCharacters((state) => state.value);
  const hydrated = useHydratedStore(
    useSpExtractionMonitoringEnabled,
    useSpExtractionThresholdSp,
    useSpFarmCharacters
  );

  if (!hydrated) return null;

  return (
    <div className="space-y-1 text-[0.6875rem] text-text-dim">
      <label
        className={cx('flex w-fit items-center gap-2 text-xs text-text', tappableRowClassName)}
      >
        <Checkbox checked={enabled} onChange={() => void setEnabled(!enabled)} />
        {t('settings.spExtractionEnabledLabel')}
      </label>
      {!enabled && <p className="text-warning">{t('settings.spExtractionOffNote')}</p>}
      <p>{t('settings.spExtractionEnabledHint')}</p>
      {enabled && spFarm.length === 0 && (
        <p className="text-warning">{t('characters.spFarmHint')}</p>
      )}
      {enabled && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={thresholdId}>{t('settings.spExtractionThresholdLabel')}</label>
            <TextInput
              id={thresholdId}
              size="sm"
              type="number"
              min={SP_EXTRACTION_CHUNK_SP}
              step={SP_EXTRACTION_CHUNK_SP}
              value={threshold}
              onChange={(event) => {
                const parsed = Math.round(Number(event.target.value));
                if (!Number.isFinite(parsed) || parsed <= 0) return;
                void setThreshold(parsed);
              }}
              className="w-28"
            />
          </div>
          <p>{t('settings.spExtractionThresholdHint')}</p>
        </>
      )}
    </div>
  );
}
