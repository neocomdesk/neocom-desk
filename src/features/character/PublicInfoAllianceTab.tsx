import { formatCount } from '@/lib/formatCount';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AtWarFact } from '@/features/wars/AtWarFact';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { allianceLogoUrl } from '@/lib/eveImages';
import { allianceZkillUrl, fetchAllianceStats } from '@/lib/zkillboard';
import { useGroupReport } from '@/features/travel/useGroupReport';
import { InfoFold } from '@/features/entities/systemInfo/InfoFold';
import { NO_DATA } from '@/features/entities/systemInfo/StatTile';
import { GroupOverview } from './GroupOverview';
import { corporationAge } from './corporationInfo';
import { resolveNames } from './names';
import { loadPublicAllianceCorporations, type PublicAllianceInfo } from './publicInfoData';
import { CorporationEntry, PersonLink } from './PublicInfoParts';
import { fullDate, monthYear, termClassName } from './publicInfoStyles';

export interface PublicInfoAllianceTabProps {
  data: PublicAllianceInfo;
}

const NO_NAMES: ReadonlyMap<number, string> = new Map();

export default function PublicInfoAllianceTab({ data }: PublicInfoAllianceTabProps) {
  const { t } = useTranslation();
  const allianceId = data.alliance_id;
  const [now] = useState(() => new Date());
  const loadStats = useCallback(() => fetchAllianceStats(allianceId), [allianceId]);
  const loadMembers = useCallback(() => loadPublicAllianceCorporations(allianceId), [allianceId]);
  const { combat, loading } = useGroupReport('alliances', allianceId);
  const stats = useAsyncLoad(loadStats).data ?? null;
  const members = useAsyncLoad(loadMembers).data ?? null;

  const executorId = data.executor_corporation_id;
  const nameIds = [data.creator_id, data.creator_corporation_id, executorId, data.faction_id]
    .filter((id): id is number => id !== undefined)
    .join(',');

  const loadNames = useCallback(() => resolveNames(nameIds.split(',').map(Number)), [nameIds]);
  const names = useAsyncLoad(loadNames).data ?? NO_NAMES;

  const name = (id: number) => names.get(id) ?? null;
  const age = corporationAge(data.date_founded, now);
  const ready = stats?.kind === 'stats' ? stats.stats : null;
  const corporations = members?.corporations ?? null;
  const corporationCount = corporations && formatCount(corporations.length);
  const size =
    stats !== null && ready?.memberCount == null
      ? { label: t('publicInfo.corporations'), value: corporationCount ?? NO_DATA }
      : {
          label: t('publicInfo.pilots'),
          value: ready?.memberCount == null ? NO_DATA : formatCount(ready.memberCount),
          sub:
            corporations === null || corporations.length === 0
              ? undefined
              : t('publicInfo.memberCorporationsCount', {
                  count: corporations.length,
                  formatted: corporationCount,
                }),
        };

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-4">
        <img
          src={allianceLogoUrl(allianceId, 128)}
          crossOrigin="anonymous"
          alt=""
          width={64}
          height={64}
          className="size-16 shrink-0 rounded-xs border border-line"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-text-dim">[{data.ticker}]</p>
          {executorId !== undefined && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className={termClassName}>{t('publicInfo.executor')}</span>
              <CorporationEntry id={executorId} name={name(executorId)} />
            </p>
          )}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <ExternalLink href={allianceZkillUrl(allianceId)}>
            {t('publicInfo.zkillboard')}
          </ExternalLink>
        </div>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 empty:hidden">
        <AtWarFact allianceId={allianceId} />
      </dl>

      <GroupOverview
        subject="alliance"
        groupId={allianceId}
        memberIds={corporations?.map((corporation) => corporation.id) ?? null}
        size={size}
        combat={combat}
        loading={loading}
        stats={stats}
      />

      <InfoFold
        title={t('publicInfo.about')}
        summary={t('publicInfo.foundedOn', { date: monthYear(data.date_founded) })}
        openByDefault={!combat && !loading}
      >
        <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2">
          <dt className={termClassName}>{t('publicInfo.founder')}</dt>
          <dd>
            <PersonLink id={data.creator_id} name={name(data.creator_id)} />
          </dd>
          <dt className={termClassName}>{t('publicInfo.foundingCorporation')}</dt>
          <dd className="min-w-0">
            <CorporationEntry
              id={data.creator_corporation_id}
              name={name(data.creator_corporation_id)}
            />
          </dd>
          <dt className={termClassName}>{t('publicInfo.founded')}</dt>
          <dd>
            {fullDate(data.date_founded)}
            {age && (
              <span className="ml-2 text-text-dim">
                {t('publicInfo.ageValue', { years: age.years, months: age.months })}
              </span>
            )}
          </dd>
          {data.faction_id !== undefined && (
            <>
              <dt className={termClassName}>{t('publicInfo.faction')}</dt>
              <dd>{name(data.faction_id) ?? `#${data.faction_id}`}</dd>
            </>
          )}
        </dl>
      </InfoFold>

      {corporations && corporations.length > 0 && (
        <InfoFold title={t('publicInfo.memberCorporations')} summary={corporationCount}>
          <ul className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2 md:grid-cols-3">
            {corporations.map((corporation) => (
              <li key={corporation.id} className="min-w-0">
                <CorporationEntry id={corporation.id} name={corporation.name} />
              </li>
            ))}
          </ul>
        </InfoFold>
      )}
    </div>
  );
}
