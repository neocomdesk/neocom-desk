import { useTranslation } from 'react-i18next';
import { TypeIcon } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { cx } from '@/lib/cx';
import type { ForecastView } from './coloniesView';
import { forecastLineText, forecastNote, TONE_CLASS, type ColonyNames } from './colonyPageText';

export function ColonyForecast({
  forecast,
  nowMs,
  names,
}: {
  forecast: ForecastView;
  nowMs: number;
  names: ColonyNames;
}) {
  const { t } = useTranslation();
  if (forecast.kind !== 'lines') {
    return <p className="text-xs text-text-dim">{forecastNote(forecast, nowMs, t)}</p>;
  }
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold">{t('piColonies.page.forecast.title')}</h4>
      <ul className="space-y-1">
        {forecast.lines.map((line) => {
          const { name, text, at } = forecastLineText(line, nowMs, names, t);
          return (
            <li
              key={line.kind === 'fill' ? `pin-${line.pinId}` : `schematic-${line.schematicId}`}
              className="grid grid-cols-[1.25rem_1fr] items-center gap-x-2 text-xs sm:grid-cols-[1.25rem_11rem_1fr]"
            >
              {line.kind === 'factories' ? (
                <TypeIcon typeId={line.typeId} size={32} width={20} height={20} />
              ) : line.store === 'launchpad' ? (
                <Icon.PiLaunchpad className="size-5 text-text-dim" aria-hidden="true" />
              ) : (
                <Icon.Container className="size-5 text-text-dim" aria-hidden="true" />
              )}
              <span>{name}</span>
              <span className={cx('max-sm:col-start-2', TONE_CLASS[line.tone])}>
                {text} {at && <span className="text-text-dim">{`· ${at}`}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
