import { createNumberFormat } from '@/lib/numberLocale';
import { formatCount } from '@/lib/formatCount';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AtWarFact } from '@/features/wars/AtWarFact';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { EveMarkupText } from '@/components/EveMarkupText';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { allianceLogoUrl, corporationLogoUrl } from '@/lib/eveImages';
import { corporationZkillUrl, fetchCorporationStats } from '@/lib/zkillboard';
import { useGroupReport } from '@/features/travel/useGroupReport';
import { InfoFold } from '@/features/entities/systemInfo/InfoFold';
import { GroupOverview } from './GroupOverview';
import { corporationAge, corporationTaxPercent } from './corporationInfo';
import { loadPublicAllianceHistory, type PublicCorporationInfo } from './publicInfoData';
import { loadStationName } from './stations';
import { useEntityName } from './useEntityName';
import { AllianceLink, PlaceLink } from '@/features/entities';
import { PersonLink } from './PublicInfoParts';
import {
  fullDate,
  monthYear,
  sectionHeading,
  statusWordClassName,
  termClassName,
  websiteUrl,
} from './publicInfoStyles';

const formatDecimal = createNumberFormat({ maximumFractionDigits: 3 });

const NO_MEMBERS: readonly number[] = [];

export interface PublicInfoCorporationTabProps {
  data: PublicCorporationInfo;
  allianceId: number | null;
  allianceName?: string;
  onOpenAlliance?: () => void;
}

export default function PublicInfoCorporationTab({
  data,
  allianceId,
  allianceName,
  onOpenAlliance,
}: PublicInfoCorporationTabProps) {
  const { t } = useTranslation();
  const corporationId = data.corporation_id;
  const [now] = useState(() => new Date());
  const factionName = useEntityName(data.faction_id);

  const key = String(corporationId);
  const loadStats = useCallback(() => fetchCorporationStats(corporationId), [corporationId]);
  const loadHistory = useCallback(
    () => loadPublicAllianceHistory(corporationId).catch(() => null),
    [corporationId]
  );
  const { combat, loading } = useGroupReport('corporations', corporationId);
  const homeStationId = data.home_station_id;
  const loadStation = useCallback(
    () => loadStationName(homeStationId ?? 0).catch(() => null),
    [homeStationId]
  );
  const stats = useKeyedLoad(key, loadStats).data ?? null;
  const history = useKeyedLoad(key, loadHistory).data ?? null;
  const stationName =
    useKeyedLoad(homeStationId === undefined ? null : String(homeStationId), loadStation).data ??
    null;

  const age = corporationAge(data.date_founded, now);
  const website = websiteUrl(data.url);
  const description = data.description?.trim() ?? '';
  const current = history?.rows[0];
  const allianceSince =
    allianceId !== null && current?.allianceId === allianceId ? current.startDate : null;

  const taxPercent = corporationTaxPercent(data);
  const founded = data.date_founded;
  const summary = [
    founded && t('publicInfo.foundedOn', { date: monthYear(founded) }),
    taxPercent !== null && t('publicInfo.taxOf', { value: formatDecimal(taxPercent) }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-4">
        <img
          src={corporationLogoUrl(corporationId, 128)}
          crossOrigin="anonymous"
          alt=""
          width={64}
          height={64}
          className="size-16 shrink-0 rounded-xs border border-line"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-text-dim">[{data.ticker}]</span>
            {data.war_eligible && (
              <span className={`${statusWordClassName} text-text-dim`}>
                {t('publicInfo.warEligible')}
              </span>
            )}
            {allianceId !== null && (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <img
                  src={allianceLogoUrl(allianceId, 32)}
                  crossOrigin="anonymous"
                  alt=""
                  width={16}
                  height={16}
                  className="shrink-0 rounded-xs"
                />
                {onOpenAlliance ? (
                  <button type="button" onClick={onOpenAlliance} className={inlineLinkClassName}>
                    {allianceName ?? `#${allianceId}`}
                  </button>
                ) : (
                  <span>{allianceName ?? `#${allianceId}`}</span>
                )}
                {allianceSince && (
                  <span className="text-xs text-text-dim">
                    {t('publicInfo.allianceSince', { date: monthYear(allianceSince) })}
                  </span>
                )}
              </span>
            )}
          </div>
          {data.ceo_id !== undefined && (
            <div className="flex items-center gap-2">
              <span className={termClassName}>{t('publicInfo.ceo')}</span>
              <PersonLink id={data.ceo_id} name={data.ceoName} />
            </div>
          )}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <ExternalLink href={corporationZkillUrl(corporationId)}>
            {t('publicInfo.zkillboard')}
          </ExternalLink>
          {website && <ExternalLink href={website}>{t('publicInfo.website')}</ExternalLink>}
        </div>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 empty:hidden">
        <AtWarFact corporationId={corporationId} allianceId={allianceId ?? undefined} />
      </dl>

      <GroupOverview
        subject="corporation"
        groupId={corporationId}
        memberIds={NO_MEMBERS}
        size={{ label: t('publicInfo.memberCount'), value: formatCount(data.member_count) }}
        combat={combat}
        loading={loading}
        stats={stats}
      />

      <InfoFold title={t('publicInfo.about')} summary={summary} openByDefault={!combat && !loading}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="min-w-0 space-y-5 self-start">
            <dl className="grid grid-cols-[6.5rem_1fr] items-center gap-x-3 gap-y-2">
              <dt className={termClassName}>{t('publicInfo.founder')}</dt>
              <dd>
                <PersonLink id={data.creator_id} name={data.creatorName} />
              </dd>
              {founded && (
                <>
                  <dt className={termClassName}>{t('publicInfo.founded')}</dt>
                  <dd>
                    {fullDate(founded)}
                    {age && (
                      <span className="ml-2 text-text-dim">
                        {t('publicInfo.ageValue', { years: age.years, months: age.months })}
                      </span>
                    )}
                  </dd>
                </>
              )}
              {taxPercent !== null && (
                <>
                  <dt className={termClassName}>{t('publicInfo.taxRate')}</dt>
                  <dd className="tabular-nums">{formatDecimal(taxPercent)}%</dd>
                </>
              )}
              {data.home_station_id !== undefined && (
                <>
                  <dt className={termClassName}>{t('publicInfo.homeStation')}</dt>
                  <dd>
                    {stationName === null ? (
                      `#${data.home_station_id}`
                    ) : (
                      <PlaceLink id={data.home_station_id}>{stationName}</PlaceLink>
                    )}
                  </dd>
                </>
              )}
              {data.faction_id !== undefined && (
                <>
                  <dt className={termClassName}>{t('publicInfo.faction')}</dt>
                  <dd>{factionName ?? `#${data.faction_id}`}</dd>
                </>
              )}
              {data.shares !== undefined && (
                <>
                  <dt className={termClassName}>{t('publicInfo.shares')}</dt>
                  <dd className="tabular-nums">{formatCount(data.shares)}</dd>
                </>
              )}
            </dl>
            {history && history.rows.length > 0 && (
              <section className="space-y-1.5" aria-label={t('publicInfo.allianceHistory')}>
                <h3 className={sectionHeading}>{t('publicInfo.allianceHistory')}</h3>
                <ol className="border-l-2 border-line">
                  {history.rows.map((row) => (
                    <li
                      key={row.recordId}
                      className="relative flex flex-col py-1 pl-3 sm:flex-row sm:gap-2"
                    >
                      <span
                        aria-hidden
                        className={`absolute top-2.5 -left-[5px] size-2 rounded-full ${row.endDate === null ? 'bg-text' : 'bg-line-bright'}`}
                      />
                      {row.allianceId === null ? (
                        <span className="text-text-dim">{t('publicInfo.noAlliance')}</span>
                      ) : (
                        <AllianceLink id={row.allianceId} className="text-left">
                          {history.names.get(row.allianceId) ?? `#${row.allianceId}`}
                        </AllianceLink>
                      )}
                      <span className="text-xs text-text-dim sm:text-sm">
                        {row.endDate === null
                          ? t('publicInfo.periodOngoing', { start: monthYear(row.startDate) })
                          : t('publicInfo.period', {
                              start: monthYear(row.startDate),
                              end: monthYear(row.endDate),
                            })}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            {description !== '' && (
              <section className="space-y-1.5" aria-label={t('publicInfo.description')}>
                <h3 className={sectionHeading}>{t('publicInfo.description')}</h3>
                <EveMarkupText markup={description} className="text-text" />
              </section>
            )}
          </div>
        </div>
      </InfoFold>
    </div>
  );
}
