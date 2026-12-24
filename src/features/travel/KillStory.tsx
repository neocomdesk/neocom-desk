import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatNumber } from '@/lib/numberLocale';
import { LoadFailedState, Spinner, TypeIcon, buttonClassName } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { Pill, type PillTone } from '@/components/ui/Pill';
import type {
  KillStory as Story,
  KillStoryRow,
  KillTie,
  NearbyKill,
} from '@/engine/losses/killStory';
import type { StarMapModel } from '@/engine/starMap/model';
import { cx } from '@/lib/cx';
import { battleSlug } from '@/engine/losses/battleLink';
import { tabPath } from '@/lib/pageTabs';
import { TRAVEL_TABS } from '@/app/pageTabs';
import { isStreamMode } from '@/lib/streamMode';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimeOfDay } from '@/lib/timestamp';
import { relatedKillsUrl } from '@/lib/zkillboardRelated';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { KillAreaMap } from './KillAreaMap';
import type { KillReportData } from './useKillReport';
import { useKillStory } from './useKillStory';
import type { TypeLabel } from './useTypeLabel';

const TIE_TONE: Record<KillTie, PillTone> = {
  attackerLost: 'success',
  victimScored: 'warning',
  sameAttackers: 'danger',
  corpmateLost: 'neutral',
};

function signed(minutes: number): string {
  if (minutes === 0) return '0';
  return `${minutes < 0 ? '−' : '+'}${Math.abs(minutes)}`;
}

function StoryRow({
  row,
  pilot,
  systemName,
  typeLabel,
}: {
  row: KillStoryRow;
  pilot: string | null;
  systemName: string | null;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const zone = useTimeZone();
  const { kill, isSubject, tie } = row;
  const { shipTypeId } = kill.victim;
  const pilotAndSystem = [pilot, systemName].filter((part) => part !== null).join(' · ');
  const content = (
    <>
      <span className="w-16 shrink-0 text-xs whitespace-nowrap tabular-nums">
        <span className="block text-text">{formatTimeOfDay(new Date(kill.time), zone)}</span>
        {!isSubject && (
          <span className="text-text-dim">
            {t('travel.killReport.story.minutes', { offset: signed(row.minutes) })}
          </span>
        )}
      </span>
      {shipTypeId === null ? (
        <span className="size-8 shrink-0" aria-hidden />
      ) : (
        <TypeIcon typeId={shipTypeId} size={64} className="size-8 shrink-0 rounded-xs" />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
          {shipTypeId !== null && (
            <span className={isSubject ? 'font-semibold text-text' : 'text-accent'}>
              {typeLabel(shipTypeId)}
            </span>
          )}
          {row.pods > 0 && (
            <span className="text-xs text-text-dim">{t('travel.killReport.story.pod')}</span>
          )}
          {isSubject && <Pill tone="accent">{t('travel.killReport.story.thisKill')}</Pill>}
          {tie !== null && (
            <Pill tone={TIE_TONE[tie]}>{t(`travel.killReport.story.tie.${tie}`)}</Pill>
          )}
        </span>
        <span className="block text-xs text-text-dim">{pilotAndSystem}</span>
      </span>
    </>
  );
  const className = 'flex w-full items-center gap-2.5 px-2 py-1.5 text-left';
  return (
    <li aria-current={isSubject || undefined} className="border-b border-line last:border-b-0">
      {isSubject ? (
        <div className={cx(className, 'bg-accent/10')}>{content}</div>
      ) : (
        <button
          type="button"
          onClick={() => openKillmail(kill.killmailId, { hash: kill.hash })}
          className={cx(className, rowInteractiveClassName, focusRingInsetClassName)}
        >
          {content}
        </button>
      )}
    </li>
  );
}

function StoryList({
  story,
  subject,
  scope,
  system,
  model,
  names,
  typeLabel,
}: {
  story: Story;
  subject: NearbyKill;
  scope: string;
  system: string;
  model: StarMapModel | null;
  names: KillReportData['names'];
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const pilotOf = ({ victim, victimName }: NearbyKill) =>
    victimName ?? (victim.characterId === null ? null : (names.get(victim.characterId) ?? null));
  const spot = story.rows.find((row) => row.isSubject)?.kill.locationName ?? null;
  return (
    <div className="min-w-0">
      <p className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span className="text-xl font-semibold tabular-nums">
          {t('travel.kills.modal.summary', {
            count: story.kills,
            shown: formatNumber(story.kills),
          })}
        </span>
        {spot !== null && (
          <span className="text-xs text-text-dim">
            {t('travel.killReport.story.spot', { place: spot })}
          </span>
        )}
      </p>
      <p className="mb-1 text-xs text-text-dim">{scope}</p>
      <ul aria-label={t('travel.killReport.story.tab')}>
        {story.rows.map((row) => (
          <StoryRow
            key={row.kill.killmailId}
            row={row}
            pilot={pilotOf(row.kill)}
            systemName={
              row.kill.systemId === subject.systemId
                ? null
                : (model?.byId.get(row.kill.systemId)?.name ?? null)
            }
            typeLabel={typeLabel}
          />
        ))}
      </ul>
      {system !== '' && (
        <Link
          to={`${tabPath(TRAVEL_TABS, 'battles')}/${battleSlug(system, subject.time)}`}
          className={buttonClassName({ size: 'sm', className: 'mt-2 stream:hidden' })}
        >
          {t('travel.battle.openReport')}
        </Link>
      )}
      {story.more > 0 && (
        <p className="mt-1 text-xs text-text-dim stream:hidden">
          {t('travel.killReport.story.more', { count: story.more })} ·{' '}
          <ExternalLink href={relatedKillsUrl(subject.systemId, subject.time)}>
            {system} · zKillboard
          </ExternalLink>
        </p>
      )}
    </div>
  );
}

export function KillStory({
  subject,
  report: { names, place },
  typeLabel,
  onUnavailableOnAir,
}: {
  subject: NearbyKill;
  report: KillReportData;
  typeLabel: TypeLabel;
  onUnavailableOnAir: () => void;
}) {
  const { t } = useTranslation();
  const { model, load, coversArea, countedSystems } = useKillStory(subject);
  const offAir = load.status === 'failed' && isStreamMode();
  useEffect(() => {
    if (offAir) onUnavailableOnAir();
  }, [offAir, onUnavailableOnAir]);
  if (offAir) return null;
  const { systemId } = subject;
  const onMap = model !== null && model.byId.has(systemId);
  const system = place?.name ?? model?.byId.get(systemId)?.name ?? '';
  const scope = t(
    coversArea ? 'travel.killReport.story.scopeArea' : 'travel.killReport.story.scopeSystem',
    { system }
  );

  return (
    <section
      aria-label={t('travel.killReport.story.tab')}
      className={cx('grid gap-x-6 gap-y-3', onMap && 'md:grid-cols-2')}
    >
      {onMap && (
        <KillAreaMap
          model={model}
          systemId={systemId}
          countBySystem={load.status === 'ready' ? load.story.countBySystem : undefined}
          countedSystems={countedSystems}
        />
      )}
      {load.status === 'ready' && (
        <StoryList
          story={load.story}
          subject={subject}
          scope={scope}
          system={system}
          model={model}
          names={names}
          typeLabel={typeLabel}
        />
      )}
      {load.status === 'failed' && (
        <LoadFailedState title={t('travel.killReport.story.failed')} onRetry={load.retry} />
      )}
      {load.status === 'loading' && (
        <Spinner size="sm" showLabel label={t('placeInfo.system.loadingKills')} />
      )}
    </section>
  );
}
