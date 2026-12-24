import { Trans, useTranslation } from 'react-i18next';
import {
  Button,
  DataAgeBadge,
  Eyebrow,
  LiveStatus,
  Panel,
  eyebrowClassName,
  IskAmount,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { Battle } from '@/engine/losses/battle';
import { battleSlug, formatBattleSides } from '@/engine/losses/battleLink';
import { SystemLink } from '@/features/entities';
import { MINUTE_MS } from '@/lib/age';
import { writeToClipboard } from '@/lib/clipboard';
import { cx } from '@/lib/cx';
import { formatCalendarTimestamp, formatTimeOfDay } from '@/lib/timestamp';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { SideMark, type NameOf } from './battleParts';
import { OTHERS_FILL, sideColumns, sideFill } from './sideStyle';
import type { BattlePlace, BattleReportData, BattleSides } from './useBattle';

function useWhen(): (from: number, to: number, stillGoing: boolean) => string {
  const { t } = useTranslation();
  return (from, to, stillGoing) => {
    const start = formatCalendarTimestamp(new Date(from), 'UTC');
    if (stillGoing) {
      const minutes = Math.round((to - from) / MINUTE_MS);
      return t('travel.battle.whenSoFar', { start, count: minutes });
    }
    const sameDay =
      new Date(from).toISOString().slice(0, 10) === new Date(to).toISOString().slice(0, 10);
    const end = (sameDay ? formatTimeOfDay : formatCalendarTimestamp)(new Date(to), 'UTC');
    return to - from < MINUTE_MS
      ? t('travel.battle.whenAt', { start })
      : t('travel.battle.whenRange', { start, end });
  };
}

export function BattlePlaceHeading({
  systemName,
  place,
  from,
  to = from,
  stillGoing = false,
}: {
  systemName: string;
  place: BattlePlace | null;
  from: number;
  to?: number;
  stillGoing?: boolean;
}) {
  const when = useWhen()(from, to, stillGoing);
  return (
    <div className="min-w-0">
      <h2 className="text-xl font-semibold">
        <Trans
          i18nKey="travel.battle.title"
          components={{
            place:
              place === null ? (
                <span>{systemName}</span>
              ) : (
                <SystemLink systemId={place.id}>{place.name}</SystemLink>
              ),
          }}
        />
        {place !== null && <SecurityStatus security={place.security} className="ml-2" />}
      </h2>
      <p className="text-sm text-text-dim">
        {place?.region != null && `${place.region} · `}
        {when}
      </p>
    </div>
  );
}

function ShareButton({ link }: { link: string }) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);
  const label =
    copied === 'copied'
      ? t('travel.battle.copied')
      : copied === 'failed'
        ? t('travel.battle.copyFailed')
        : t('travel.battle.share');
  return (
    <>
      <Button
        variant="primary"
        onClick={() =>
          void writeToClipboard(link).then(
            () => flash('copied'),
            () => flash('failed')
          )
        }
      >
        {label}
      </Button>
      <LiveStatus>{copied === null ? null : label}</LiveStatus>
    </>
  );
}

function LossBar({ battle: { sides, others }, nameOf }: { battle: Battle; nameOf: NameOf }) {
  const { t } = useTranslation();
  return (
    <>
      <div className="mt-3 flex items-baseline justify-between gap-4">
        <Eyebrow>{t('travel.battle.lostBySide')}</Eyebrow>
        {others.isk > 0 && (
          <span className="flex items-center gap-1.5 text-xs text-text-dim tabular-nums">
            <span aria-hidden className={cx('size-2.5 rounded-full', OTHERS_FILL)} />
            {t('travel.battle.others')} <IskAmount value={others.isk} />
          </span>
        )}
      </div>
      <div className="mt-1 flex h-2.5 gap-0.5 overflow-hidden rounded-xs" aria-hidden>
        {[...sides, others].map(
          (side, index) =>
            side.isk > 0 && (
              <span
                key={side === others ? 'others' : index}
                className={cx('min-w-1', side === others ? OTHERS_FILL : sideFill(index))}
                style={{ flexGrow: side.isk, flexBasis: 0 }}
              />
            )
        )}
      </div>
      <ul
        className={cx('mt-2 grid gap-x-6 gap-y-1 text-sm tabular-nums', sideColumns(sides.length))}
      >
        {sides.map((side, index) => (
          <li key={index} className="flex min-w-0 items-center gap-2">
            <SideMark side={index} />
            <span className="truncate max-md:flex-1">{nameOf(side.groups[0]!.id)}</span>
            <b className="shrink-0 font-semibold">
              {side.isk > 0 ? <IskAmount value={side.isk} /> : t('travel.battle.noLosses')}
            </b>
          </li>
        ))}
      </ul>
    </>
  );
}

export function BattleHero({
  place,
  at,
  report: { battle, readAt, stillGoing, edited },
  chosen,
  nameOf,
  onEdit,
  onShowOriginal,
}: {
  place: BattlePlace;
  at: number;
  report: BattleReportData;
  chosen: BattleSides | null;
  nameOf: NameOf;
  onEdit: () => void;
  onShowOriginal: () => void;
}) {
  const { t } = useTranslation();
  const query = chosen === null || !edited ? '' : `?sides=${formatBattleSides(chosen)}`;
  const link = `${window.location.origin}/battle/${battleSlug(place.name, at)}${query}`;
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <BattlePlaceHeading
            systemName={place.name}
            place={place}
            from={battle.from}
            to={battle.to}
            stillGoing={stillGoing}
          />
          {stillGoing && (
            <p className="flex items-center gap-2 text-xs text-text-dim">
              <Pill tone="warning">{t('travel.battle.stillGoing')}</Pill>
              <DataAgeBadge date={new Date(readAt)} alwaysVisible />
            </p>
          )}
          {edited && (
            <p className="flex items-center gap-2">
              <Pill tone="warning">{t('travel.battle.edited')}</Pill>
              <Button size="sm" className="stream:hidden" onClick={onShowOriginal}>
                {t('travel.battle.showOriginal')}
              </Button>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3 max-md:w-full max-md:justify-between">
          <p className="md:text-right">
            <span className={eyebrowClassName}>{t('travel.battle.iskDestroyed')}</span>
            <span className="block text-3xl font-semibold tabular-nums">
              <IskAmount value={battle.isk} />
            </span>
          </p>
          <div className="flex gap-2 stream:hidden">
            <Button onClick={onEdit}>{t('travel.battle.editSides')}</Button>
            <ShareButton key={link} link={link} />
          </div>
        </div>
      </div>
      <LossBar battle={battle} nameOf={nameOf} />
    </Panel>
  );
}
