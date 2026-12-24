import { Trans, useTranslation } from 'react-i18next';
import { Button, IskAmount, Spinner, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { Pill, type PillTone } from '@/components/ui/Pill';
import type { KillStoryRow, KillTie } from '@/engine/losses/killStory';
import { cx } from '@/lib/cx';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimeOfDay } from '@/lib/timestamp';
import type { KillmailDetail } from '@/lib/zkillboard';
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

function signedMinutes(minutes: number): string {
  if (minutes === 0) return '0m';
  return `${minutes < 0 ? '−' : '+'}${Math.abs(minutes)}m`;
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
  const under = [pilot, systemName].filter((part) => part !== null).join(' · ');
  const content = (
    <>
      <span className="w-16 shrink-0 text-xs whitespace-nowrap tabular-nums">
        <span className="block text-text">{formatTimeOfDay(new Date(kill.time), zone)}</span>
        {!isSubject && <span className="text-text-dim">{signedMinutes(row.minutes)}</span>}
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
        <span className="block truncate text-xs text-text-dim">{under}</span>
      </span>
    </>
  );
  const className = 'flex min-w-0 flex-1 items-center gap-2.5 text-left';
  return (
    <li
      aria-current={isSubject || undefined}
      className={cx(
        'relative flex items-center gap-2.5 border-b border-line px-2 py-1.5 last:border-b-0',
        isSubject ? 'bg-accent/10' : rowInteractiveClassName
      )}
    >
      {isSubject ? (
        <div className={className}>{content}</div>
      ) : (
        <button
          type="button"
          onClick={() => openKillmail(kill.killmailId, { hash: kill.hash })}
          className={cx(className, 'after:absolute after:inset-0', focusRingInsetClassName)}
        >
          {content}
        </button>
      )}
      {row.value !== null && !isSubject && (
        <IskAmount value={row.value} className="shrink-0 text-right text-sm tabular-nums" />
      )}
    </li>
  );
}

export function KillStory({
  killmailId,
  detail,
  report: { names, place },
  typeLabel,
  className,
}: {
  killmailId: number;
  detail: KillmailDetail;
  report: KillReportData;
  typeLabel: TypeLabel;
  className?: string;
}) {
  const { t } = useTranslation();
  const data = useKillStory(killmailId, detail);
  if (data === null) return null;
  const { subject, model, story } = data;
  const { systemId, time } = subject;
  const onMap = model?.byId.has(systemId) ?? false;
  const system = place?.name ?? model?.byId.get(systemId)?.name ?? '';
  const spot = story?.rows.find((row) => row.isSubject)?.kill.locationName ?? null;
  const nameOf = (row: KillStoryRow) =>
    row.kill.victimName ?? names.get(row.kill.victim.characterId ?? 0) ?? null;
  const scope = t(
    data.nextDoor === 'ready' && onMap
      ? 'travel.killReport.story.scopeArea'
      : 'travel.killReport.story.scopeSystem',
    { system }
  );

  return (
    <section aria-label={t('travel.killReport.story.title')} className={className}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4">
        <h4 className={eyebrowClassName}>{t('travel.killReport.story.title')}</h4>
        {spot !== null && (
          <span className="text-xs text-text-dim">
            {t('travel.killReport.story.spot', { place: spot })}
          </span>
        )}
      </div>
      <div className={cx('grid gap-x-6 gap-y-3', onMap && 'md:grid-cols-2')}>
        {model !== null && onMap && (
          <KillAreaMap
            model={model}
            systemId={systemId}
            countBySystem={story?.countBySystem ?? new Map()}
          />
        )}
        {story !== null ? (
          <div className="min-w-0">
            <p className="flex flex-wrap items-baseline gap-x-2 text-xl font-semibold tabular-nums">
              {t('travel.kills.modal.summary', { count: story.kills })}
              {story.value !== null && (
                <span>
                  ·{' '}
                  <Trans
                    t={t}
                    i18nKey="travel.killReport.story.destroyed"
                    components={{ amount: <IskAmount value={story.value} /> }}
                  />
                </span>
              )}
            </p>
            <p className="mb-1 text-xs text-text-dim">{scope}</p>
            <ul aria-label={t('travel.killReport.story.nearby')}>
              {story.rows.map((row) => (
                <StoryRow
                  key={row.kill.killmailId}
                  row={row}
                  pilot={nameOf(row)}
                  systemName={
                    row.kill.systemId === systemId
                      ? null
                      : (model?.byId.get(row.kill.systemId)?.name ?? null)
                  }
                  typeLabel={typeLabel}
                />
              ))}
            </ul>
            {story.more > 0 && (
              <ExternalLink
                href={relatedKillsUrl(systemId, time)}
                className="text-xs stream:hidden"
              >
                {t('travel.killReport.story.more', { count: story.more })}
              </ExternalLink>
            )}
          </div>
        ) : data.failed ? (
          <p className="flex flex-wrap items-center gap-2 text-sm text-text-dim stream:hidden">
            {t('travel.killReport.story.failed')}
            <Button size="sm" onClick={data.retry}>
              {t('common.retry')}
            </Button>
          </p>
        ) : (
          <Spinner size="sm" showLabel label={t('placeInfo.system.loadingKills')} />
        )}
      </div>
    </section>
  );
}
