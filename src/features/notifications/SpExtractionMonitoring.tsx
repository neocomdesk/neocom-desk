import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Checkbox, InfoTooltip, TextInput, Tooltip } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { inlineLinkClassName, tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { SP_EXTRACTION_CHUNK_SP } from '@/engine/skills/spExtraction';
import {
  useSpExtractionMonitoringEnabled,
  useSpExtractionThresholdSp,
  useSpFarmCharacters,
} from '@/features/character/spExtractionSettings';
import { settingsNumberClassName } from '@/features/settings/settingsFields';

function WarningMark({ text }: { text: string }) {
  return (
    <Tooltip content={text} openOnTap>
      <button
        type="button"
        aria-label={text}
        className="-m-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-warning focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon.Warn size={Icon.ICON_SIZE.sm} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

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
      <div className="flex flex-wrap items-center gap-2">
        <label
          className={cx('flex w-fit items-center gap-2 text-xs text-text', tappableRowClassName)}
        >
          <Checkbox checked={enabled} onChange={() => void setEnabled(!enabled)} />
          {t('settings.spExtractionEnabledLabel')}
        </label>
        <InfoTooltip
          label={t('settings.notifications.channelInfoLabel', {
            channel: t('settings.spExtractionEnabledLabel'),
          })}
          content={t('settings.spExtractionEnabledHint')}
        />
        {!enabled && (
          <span className="text-xs text-warning">{t('settings.spExtractionOffNote')}</span>
        )}
      </div>
      {enabled && spFarm.length === 0 && (
        <p className="flex items-center gap-2 text-xs">
          <WarningMark text={t('characters.spFarmHint')} />
          <Link to="/characters" className={inlineLinkClassName}>
            {t('settings.spFarmLink')}
          </Link>
        </p>
      )}
      {enabled && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={thresholdId}>{t('settings.spExtractionThresholdLabel')}</label>
          <TextInput
            id={thresholdId}
            type="number"
            min={SP_EXTRACTION_CHUNK_SP}
            step={SP_EXTRACTION_CHUNK_SP}
            value={threshold}
            onChange={(event) => {
              const parsed = Math.round(Number(event.target.value));
              if (!Number.isFinite(parsed) || parsed <= 0) return;
              void setThreshold(parsed);
            }}
            className={settingsNumberClassName}
          />
          <InfoTooltip
            label={t('settings.notifications.channelInfoLabel', {
              channel: t('settings.spExtractionThresholdLabel'),
            })}
            content={t('settings.spExtractionThresholdHint')}
          />
        </div>
      )}
    </div>
  );
}
