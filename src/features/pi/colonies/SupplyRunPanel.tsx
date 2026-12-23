import { useTranslation } from 'react-i18next';
import { Checkbox, IconButton, Panel, TypeIcon } from '@/components/ui';
import { LiveStatus } from '@/components/ui/LiveStatus';
import { NativeSelect } from '@/components/ui/NativeSelect';
import { touchCheckboxLabelClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import { multibuyText } from '@/engine/market/haulingPlan';
import { writeToClipboard } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { PI_CADENCE_DAYS, type PiCadenceDays } from '../cadencePref';
import { planetList } from '../piText';
import { supplyLastsText, supplyPlannedText, TONE_CLASS, type ColonyNames } from './colonyPageText';
import { FIGURE_CELL, ROW_GRID, TODO_CELL, WHEN_CELL } from './colonyRowLayout';
import type { SupplyRun } from './supplyRunModel';

const COPY_LABEL = {
  ok: 'piColonies.supply.copied',
  failed: 'piColonies.supply.copyFailed',
} as const;

function CopyMultibuy({ run }: { run: SupplyRun }) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(2000);
  const label = t('piColonies.page.supply.copyLabel');
  const blocked =
    run.copyBlocked === 'missing-detail'
      ? t('piColonies.supply.missing')
      : run.copyBlocked === 'nothing'
        ? t('piColonies.page.supply.nothingTicked')
        : null;
  return (
    <>
      <IconButton
        size="sm"
        icon={copied === 'ok' ? <Icon.Done /> : <Icon.CopyToClipboard />}
        label={label}
        tooltip={
          blocked ?? (
            <>
              {label}
              <br />
              {t('piColonies.supply.fullRate')}
            </>
          )
        }
        aria-disabled={blocked !== null}
        openOnTap={blocked !== null}
        visibleLabel={t(copied ? COPY_LABEL[copied] : 'piColonies.supply.copy')}
        onClick={() =>
          void writeToClipboard(multibuyText(run.multibuy)).then(
            () => flash('ok'),
            () => flash('failed')
          )
        }
      />
      <LiveStatus>{copied && t(COPY_LABEL[copied])}</LiveStatus>
    </>
  );
}

export function SupplyRunPanel({
  run,
  nowMs,
  names,
  unread,
  inset,
  onDaysChange,
  onToggleColony,
}: {
  run: SupplyRun;
  nowMs: number;
  names: ColonyNames;
  unread: readonly string[];
  inset: boolean;
  onDaysChange: (days: PiCadenceDays) => void;
  onToggleColony: (key: string) => void;
}) {
  const { t } = useTranslation();
  const volume = (m3: number) => t('piColonies.expanded.broughtInM3', { m3: formatCount(m3) });
  const pickable = run.hosts.length + run.missing.length > 1;
  const include = (key: string, planetId: number, included: boolean) => (
    <label className={touchCheckboxLabelClassName}>
      <Checkbox
        checked={included}
        aria-label={t('piColonies.page.supply.include', { planet: names.planet(planetId) })}
        onChange={() => onToggleColony(key)}
      />
    </label>
  );
  return (
    <Panel
      title={t('piColonies.supply.title')}
      meta={supplyPlannedText(run.planned, names, t)}
      padded={false}
      actions={
        <span className="flex items-center gap-2">
          <NativeSelect
            size="sm"
            aria-label={t('piColonies.supply.window')}
            value={run.days}
            onChange={(event) => onDaysChange(Number(event.target.value) as PiCadenceDays)}
          >
            {PI_CADENCE_DAYS.map((days) => (
              <option key={days} value={days}>
                {t('piColonies.page.supply.days', { count: days })}
              </option>
            ))}
          </NativeSelect>
          <CopyMultibuy run={run} />
        </span>
      }
    >
      <ul>
        {run.rows.map((line, i) => {
          const host = names.planet(line.hostPlanetId);
          const lasts = supplyLastsText(line, nowMs, t);
          const move = { units: formatCount(line.units), product: names.type(line.typeId) };
          const firstOfHost = run.rows[i - 1]?.hostKey !== line.hostKey;
          return (
            <li
              key={line.key}
              className={cx(
                'flex min-h-14 items-center gap-3 border-t border-line px-3 py-2 first:border-t-0',
                !line.included && 'text-text-dim'
              )}
            >
              {pickable &&
                (firstOfHost ? (
                  include(line.hostKey, line.hostPlanetId, line.included)
                ) : (
                  <span aria-hidden="true" className="w-4 shrink-0 touch:w-9" />
                ))}
              {inset && !pickable && (
                <span aria-hidden="true" className="w-7 shrink-0 max-md:hidden" />
              )}
              <span className="flex w-10 shrink-0 justify-center">
                <TypeIcon typeId={line.typeId} size={64} width={32} height={32} />
              </span>
              <span className={ROW_GRID}>
                <span className="order-1 text-sm font-semibold">
                  {line.sourcePlanetIds.length === 0
                    ? t('piColonies.page.supply.toHost', { host })
                    : `${planetList(names, line.sourcePlanetIds)} ${`→ ${host}`.replaceAll(' ', '\u00a0')}`}
                </span>
                <span className={cx(WHEN_CELL, TONE_CLASS.dim)}>
                  {lasts && [lasts.text, lasts.at].filter(Boolean).join(' · ')}
                </span>
                <span className={cx(TODO_CELL, 'text-sm')}>
                  {t(
                    line.sourcePlanetIds.length === 0
                      ? 'piColonies.page.supply.bring'
                      : 'piColonies.page.supply.move',
                    move
                  )}
                </span>
                <span className={cx(FIGURE_CELL, 'text-text-dim')}>
                  {line.m3 === null ? t('piColonies.supply.volumeUnknown') : volume(line.m3)}
                </span>
              </span>
              <span aria-hidden="true" className="w-4 shrink-0" />
            </li>
          );
        })}
      </ul>
      {(run.rows.length > 1 || run.missing.length > 0 || unread.length > 0) && (
        <div className="space-y-1 border-t border-line px-3 py-2 text-xs text-text-dim">
          {run.rows.length > 1 && (
            <p className="tabular-nums">
              {t('piColonies.page.supply.total', {
                units: formatCount(run.units),
                volume: run.volumeIncomplete
                  ? t('piColonies.supply.volumeIncomplete', { volume: volume(run.m3) })
                  : volume(run.m3),
              })}
            </p>
          )}
          {run.missing.length > 0 && (
            <>
              <p className="text-warning">{t('piColonies.supply.missing')}</p>
              {run.missing.map((host) => (
                <span key={host.key} className="flex items-center gap-2">
                  {include(host.key, host.planetId, host.included)}
                  {names.planet(host.planetId)}
                </span>
              ))}
            </>
          )}
          {unread.length > 0 && (
            <p className="text-warning">
              {t('piColonies.supply.unread', { names: unread.join(', ') })}
            </p>
          )}
        </div>
      )}
    </Panel>
  );
}
