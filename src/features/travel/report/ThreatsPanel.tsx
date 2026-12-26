import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import type { Concern, ThreatHull } from '@/engine/pilotList/dscanThreats';
import { hullSightings, type ReportPilot } from '@/engine/pilotList/localReport';
import { changeLabel, type ScanChanges } from '@/engine/pilotList/scanCompare';
import { cx } from '@/lib/cx';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { killAge, rangeText, R } from './text';

const CONCERN: Record<Concern, { tone: string; glyph: typeof Icon.Warn }> = {
  pin: { tone: 'text-danger', glyph: Icon.SeverityCritical },
  more: { tone: 'text-danger', glyph: Icon.SeverityCritical },
  hurt: { tone: 'text-warning', glyph: Icon.Warn },
};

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
        shipName === null ? t(`${R}threats.title`) : t(`${R}threats.titleShip`, { ship: shipName })
      }
      meta={t(`${R}threats.meta`, { grid: onGrid, scan: total - onGrid, context: voice })}
      padded={false}
    >
      <ol className="divide-y divide-line">
        {threats.map((hull) => {
          const name = nameOf(hull.typeId);
          const range = rangeText(hull.minKm, hull.maxKm);
          const change = changes?.hulls.find((c) => c.typeId === hull.typeId);
          const label = change === undefined ? null : changeLabel(change);
          const { tone, glyph: Glyph } = CONCERN[hull.concern];
          const { sightings, more } = hullSightings(pilots, hull.typeId, now);
          return (
            <li
              key={hull.typeId}
              className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 px-3 py-2 text-sm lg:grid-cols-[4.5rem_16rem_9rem_minmax(0,1fr)] lg:items-center"
            >
              <span
                className={cx(
                  'tabular-nums',
                  range === null ? 'text-text-dim' : 'font-semibold text-text'
                )}
              >
                {range ?? t(`${R}threats.onScan`)}
              </span>
              <span className="min-w-0">
                <span className="font-semibold">{name}</span>
                {hull.count > 1 && <span className="ml-1.5 text-text-dim">×{hull.count}</span>}{' '}
                <span className="text-xs text-text-dim">{groupLabel(hull.groupId)}</span>
                {label !== null && label !== 'gone' && (
                  <span className="ml-2 text-xs font-medium text-warning">
                    {t(`${R}change.${label}`, { count: change?.fewer })}
                  </span>
                )}
              </span>
              <span className={cx('inline-flex items-center gap-1.5 text-xs', tone)}>
                <Glyph size={Icon.ICON_SIZE.sm} aria-hidden />
                {t(`${R}concern.${hull.concern}`, { context: voice })}
              </span>
              {sightings.length > 0 && (
                <ul className="col-span-2 col-start-2 flex flex-wrap gap-x-4 text-xs text-text-dim lg:col-span-1 lg:col-start-4">
                  {sightings.map((sighting) => {
                    const age = killAge(now, sighting.timeMs, sighting.byDay, t);
                    const text = t(`${R}threats.kill`, { age });
                    const { killmailId, hash } = sighting;
                    return (
                      <li key={sighting.name}>
                        {sighting.name},{' '}
                        {killmailId === undefined ? (
                          text
                        ) : (
                          <button
                            type="button"
                            className="text-accent underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                            aria-label={t(`${R}threats.openKill`, {
                              pilot: sighting.name,
                              hull: name,
                              age,
                            })}
                            onClick={() => openKillmail(killmailId, { hash })}
                          >
                            {text}
                          </button>
                        )}
                      </li>
                    );
                  })}
                  {more > 0 && <li>+{more}</li>}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
