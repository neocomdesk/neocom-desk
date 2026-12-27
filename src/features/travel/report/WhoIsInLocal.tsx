import { useTranslation } from 'react-i18next';
import { Panel } from '@/components/ui';
import { CorporationLink } from '@/features/entities/EntityLink';
import { localOrgs, type ReportPilot } from '@/engine/pilotList/localReport';
import { cx } from '@/lib/cx';
import { REPORT } from './text';

export function WhoIsInLocal({
  pilots,
  overflow,
}: {
  pilots: readonly ReportPilot[];
  overflow: number;
}) {
  const { t } = useTranslation();
  const { orgs, others, corporations } = localOrgs(pilots);
  const entries = [
    ...orgs.map((org) => ({
      key: String(org.id),
      corporationId: org.id,
      name: org.name ?? t('travel.pilot.list.org.unnamed', { id: org.id }),
      count: org.count,
      dangerous: org.dangerous,
      unknown: org.unknown,
    })),
    ...(others.count > 0
      ? [{ key: 'others', corporationId: null, name: t(`${REPORT}who.others`), ...others }]
      : []),
  ];
  return (
    <Panel
      title={t(`${REPORT}who.title`)}
      meta={t(`${REPORT}who.meta`, {
        pilots: t('travel.pilot.list.groupCount', { count: pilots.length }),
        corporations: t(`${REPORT}who.corporations`, { count: corporations }),
      })}
      padded={false}
    >
      <ul className="grid gap-x-6 gap-y-2 p-3 sm:grid-cols-2 xl:grid-cols-4">
        {entries.map((entry) => (
          <li key={entry.key} className="text-sm">
            <span className="flex justify-between gap-3">
              <span className="font-semibold">
                {entry.corporationId === null ? (
                  entry.name
                ) : (
                  <CorporationLink id={entry.corporationId}>{entry.name}</CorporationLink>
                )}
              </span>
              <span className="tabular-nums">{entry.count}</span>
            </span>
            <span aria-hidden className="mt-1 flex h-1.5 rounded-xs bg-panel-2">
              <span
                className="rounded-xs bg-danger"
                style={{ width: `${(entry.dangerous / pilots.length) * 100}%` }}
              />
              <span
                className="rounded-xs bg-text-dim"
                style={{ width: `${((entry.count - entry.dangerous) / pilots.length) * 100}%` }}
              />
            </span>
            <span className={cx('text-xs', entry.dangerous > 0 ? 'text-danger' : 'text-text-dim')}>
              {entry.dangerous > 0
                ? t('travel.pilot.list.org.dangerous', { count: entry.dangerous })
                : entry.unknown === 0 && overflow === 0 && t(`${REPORT}who.noneDangerous`)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
