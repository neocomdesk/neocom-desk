import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { Concern, ThreatHull, Where } from '@/engine/pilotList/dscanThreats';
import { formatDistanceRange } from '@/engine/pilotList/formatDistanceKm';
import { hullSightings, type ReportPilot } from '@/engine/pilotList/localReport';
import { rowLabels, type ScanChanges } from '@/engine/pilotList/scanCompare';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { killAge, REPORT } from './text';

const CONCERN: Record<Concern, { tone: string; glyph: typeof Icon.Warn }> = {
  pin: { tone: 'text-danger', glyph: Icon.SeverityCritical },
  more: { tone: 'text-danger', glyph: Icon.SeverityCritical },
  hurt: { tone: 'text-warning', glyph: Icon.Warn },
};

const sightingClassName = 'max-sm:min-h-6 max-sm:leading-6 touch:min-h-6 touch:leading-6';

export function ThreatsPanel({
  threats,
  pilots,
  changes,
  nameOf,
  groupLabel,
  shipName,
  voice,
  now,
}: {
  threats: readonly ThreatHull[];
  pilots: readonly ReportPilot[];
  changes: ScanChanges | null | undefined;
  nameOf: (typeId: number) => string;
  groupLabel: (groupId: number) => string;
  shipName: string | null;
  voice: string | undefined;
  now: number;
}) {
  const { t } = useTranslation();
  if (threats.length === 0) return null;
  const onGrid = threats.reduce((sum, hull) => sum + hull.onGrid, 0);
  const total = threats.reduce((sum, hull) => sum + hull.count, 0);
  return (
    <Panel
      title={
        shipName === null
          ? t(`${REPORT}threats.title`)
          : t(`${REPORT}threats.titleShip`, { ship: shipName })
      }
      meta={
        <span className="max-sm:order-last max-sm:basis-full">
          {t(`${REPORT}threats.meta`, { grid: onGrid, scan: total - onGrid, context: voice })}
        </span>
      }
      metaOwnRow
      padded={false}
    >
      <ol className="divide-y divide-line">
        {threats.map((hull) => {
          const name = nameOf(hull.typeId);
          const range = formatDistanceRange(hull.minKm, hull.maxKm);
          const where: Where = hull.onGrid > 0 ? 'on' : hull.unreadable ? 'unread' : 'off';
          const change = changes?.hulls.find((c) => c.typeId === hull.typeId);
          const labels =
            change === undefined
              ? []
              : rowLabels(
                  change,
                  where,
                  threats.some((other) => other.typeId === hull.typeId && other.onGrid > 0)
                ).filter((label) => label !== 'gone');
          const { tone, glyph: Glyph } = CONCERN[hull.concern];
          const { sightings, more } = hullSightings(pilots, hull.typeId, now);
          return (
            <li
              key={`${hull.typeId}-${where}`}
              className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 px-3 py-2 text-sm lg:grid-cols-[4.5rem_16rem_9rem_minmax(0,1fr)] lg:items-center"
            >
              <span
                className={cx(
                  'tabular-nums',
                  range === null ? 'text-text-dim' : 'font-semibold text-text'
                )}
              >
                {range ?? (hull.unreadable ? '?' : t(`${REPORT}threats.onScan`))}
              </span>
              <span className="min-w-0">
                <span className="font-semibold">{name}</span>
                {hull.count > 1 && <span className="ml-1.5 text-text-dim">×{hull.count}</span>}{' '}
                <span className="text-xs text-text-dim">{groupLabel(hull.groupId)}</span>
                {labels.map((label) => (
                  <span
                    key={label}
                    className="ml-2 text-xs font-medium whitespace-nowrap text-warning"
                  >
                    {t(`${REPORT}change.${label}`, { count: change?.fewer })}
                  </span>
                ))}
              </span>
              <span className={cx('inline-flex items-center gap-1.5 text-xs', tone)}>
                <Glyph size={Icon.ICON_SIZE.sm} aria-hidden />
                {t(`${REPORT}concern.${hull.concern}`, { context: voice })}
              </span>
              {sightings.length > 0 && (
                <ul className="col-span-2 col-start-2 flex flex-wrap gap-x-4 text-xs text-text-dim lg:col-span-1 lg:col-start-4">
                  {sightings.map((sighting) => {
                    const age = killAge(now, sighting.timeMs, sighting.byDay, t);
                    const text = t(`${REPORT}threats.kill`, { age });
                    const { killmailId, hash } = sighting;
                    return (
                      <li key={sighting.name} className={sightingClassName}>
                        {sighting.name}
                        {t(`${REPORT}listSeparator`)}
                        {killmailId === undefined ? (
                          text
                        ) : (
                          <button
                            type="button"
                            className={inlineLinkClassName}
                            aria-label={t(`${REPORT}threats.openKill`, {
                              kill: text,
                              pilot: sighting.name,
                              hull: name,
                            })}
                            onClick={() => openKillmail(killmailId, { hash })}
                          >
                            {text}
                          </button>
                        )}
                      </li>
                    );
                  })}
                  {more > 0 && <li className={sightingClassName}>+{more}</li>}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
