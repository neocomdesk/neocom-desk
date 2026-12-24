import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CharacterAvatar, Eyebrow, IskAmount, Spinner, TypeIcon } from '@/components/ui';
import { Collapse } from '@/components/ui/Collapse';
import { CaretToggle } from '@/components/ui/Disclosure';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { isRowOwnEvent } from '@/components/ui/rowEvents';
import { RowTappableContext } from '@/components/ui/tooltipHold';
import type { BattleHull } from '@/engine/losses/battle';
import { CharacterLink, ItemInfoLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import type { TypeLabel } from '../useTypeLabel';
import { LossLink } from './BattlePilots';
import type { NameOf } from './battleParts';
import { usePilotNames, useTopRows } from './useBattleRows';

const TOP_HULLS = 10;
const TOP_PILOTS = 24;
const TOP_ON_STREAM = 3;

const COUNT = 'hidden w-20 shrink-0 text-right tabular-nums @md:block';
const ISK = 'w-14 shrink-0 text-right tabular-nums';

interface RowProps {
  nameOf: NameOf;
  typeLabel: TypeLabel;
}

export function BattleHullList({
  hulls,
  nameOf,
  typeLabel,
}: RowProps & { hulls: readonly BattleHull[] }) {
  const { t } = useTranslation();
  const { shown, toggle } = useTopRows(hulls, TOP_HULLS);
  const lostTypes = hulls.filter(({ lost }) => lost > 0).length;
  return (
    <>
      <div className="flex items-baseline gap-2">
        <span className="w-9 shrink-0 md:w-6 touch:w-9 stream:hidden" aria-hidden />
        <Eyebrow className="min-w-0 flex-1">
          <span className="stream:hidden">{t('travel.battle.ship')}</span>
          <span className="hidden stream:inline">{t('travel.battle.topShipsLost')}</span>
        </Eyebrow>
        <Eyebrow className={cx(COUNT, 'stream:hidden')}>{t('travel.battle.flown')}</Eyebrow>
        <Eyebrow className={COUNT}>{t('travel.battle.lostColumn')}</Eyebrow>
        <Eyebrow className={ISK}>ISK</Eyebrow>
      </div>
      {lostTypes === 0 && (
        <p className="hidden py-1.5 text-sm text-text-dim stream:block">
          {t('travel.battle.noLosses')}
        </p>
      )}
      <ul className="divide-y divide-line text-sm">
        {shown.map((hull, index) => (
          <HullRow
            key={hull.shipTypeId ?? 'unknown'}
            hull={hull}
            offStream={hull.lost === 0 || index >= TOP_ON_STREAM}
            nameOf={nameOf}
            typeLabel={typeLabel}
          />
        ))}
      </ul>
      {toggle}
      {lostTypes > TOP_ON_STREAM && (
        <p className="hidden pt-1 text-xs text-text-dim stream:block">
          {t('travel.battle.moreTypes', { count: lostTypes - TOP_ON_STREAM })}
        </p>
      )}
    </>
  );
}

function HullRow({
  hull: { shipTypeId, lost, isk, pilots },
  offStream,
  nameOf,
  typeLabel,
}: RowProps & { hull: BattleHull; offStream: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const hasPilots = pilots.length > 0;
  const toggle = () => setOpen(!open);
  const ship = shipTypeId === null ? t('travel.battle.unknownShip') : typeLabel(shipTypeId);
  const flown = formatNumber(pilots.length);
  return (
    <li className={cx(offStream && 'stream:hidden')}>
      <div
        className={cx(
          '-mx-2 flex min-h-10 items-center gap-2 py-1 pr-2 pl-2',
          hasPilots && cx('cursor-pointer', rowInteractiveClassName)
        )}
        onClick={hasPilots ? (event) => isRowOwnEvent(event) && toggle() : undefined}
      >
        <span className="flex w-9 shrink-0 md:w-6 touch:w-9 stream:hidden">
          {hasPilots && (
            <CaretToggle
              dense
              expanded={open}
              label={t('travel.battle.pilotsOf', { name: ship })}
              onClick={toggle}
            />
          )}
        </span>
        {shipTypeId === null ? (
          <span className="size-8 shrink-0" aria-hidden />
        ) : (
          <TypeIcon
            typeId={shipTypeId}
            size={64}
            className="size-8 shrink-0 rounded-xs border border-line bg-panel-2"
          />
        )}
        <span className="min-w-0 flex-1">
          <span className="block break-words @md:truncate">
            {shipTypeId === null ? ship : <ItemInfoLink typeId={shipTypeId}>{ship}</ItemInfoLink>}
          </span>
          <span className="flex flex-wrap gap-x-2 text-xs text-text-dim tabular-nums @md:hidden">
            {hasPilots && (
              <span className="stream:hidden">
                {t('travel.battle.flownCount', { shown: flown })}
              </span>
            )}
            {lost > 0 && (
              <span className="text-isk-neg">
                {t('travel.battle.lost', { shown: formatNumber(lost) })}
              </span>
            )}
          </span>
        </span>
        <span className={cx(COUNT, 'stream:hidden', !hasPilots && 'text-text-dim')}>
          {hasPilots ? flown : '—'}
        </span>
        <span className={cx(COUNT, lost > 0 ? 'text-isk-neg' : 'text-text-dim')}>
          {lost > 0 ? formatNumber(lost) : '—'}
        </span>
        <span className={cx(ISK, isk === 0 && 'text-text-dim')}>
          {isk > 0 ? <IskAmount value={isk} /> : '—'}
        </span>
      </div>
      {hasPilots && (
        <Collapse open={open} closeInstantly>
          <HullPilots pilots={pilots} ship={ship} nameOf={nameOf} />
        </Collapse>
      )}
    </li>
  );
}

function HullPilots({
  pilots,
  ship,
  nameOf,
}: {
  pilots: BattleHull['pilots'];
  ship: string;
  nameOf: NameOf;
}) {
  const { t } = useTranslation();
  const names = usePilotNames(pilots);
  const { shown, toggle } = useTopRows(pilots, TOP_PILOTS);
  if (names.status === 'loading')
    return <Spinner block="panel" label={t('travel.battle.loadingPilots')} />;
  return (
    <div className="-mx-2 border-t border-line bg-panel-2 px-2 py-1 stream:hidden">
      <RowTappableContext.Provider value>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-x-3">
          {shown.map(({ characterId, finalBlows, losses }) => (
            <li key={characterId} className="flex min-w-0 items-center gap-2 py-1">
              <CharacterAvatar characterId={characterId} size="md" loading="lazy" />
              <span className="min-w-0">
                <span className="block truncate">
                  <CharacterLink id={characterId}>
                    {names.data?.get(characterId) ?? nameOf(characterId)}
                  </CharacterLink>
                </span>
                {(finalBlows > 0 || losses.length > 0) && (
                  <span className="flex min-h-6 flex-wrap items-center gap-x-2 text-xs text-text-dim">
                    {finalBlows > 0 &&
                      t('travel.battle.finalBlows', {
                        count: finalBlows,
                        shown: formatNumber(finalBlows),
                      })}
                    {losses.map((loss) => (
                      <LossLink key={loss.killmailId} loss={loss} ship={ship} />
                    ))}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </RowTappableContext.Provider>
      {toggle}
    </div>
  );
}
