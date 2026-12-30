import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { RowMoreActions, TypeIcon } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import type { JumpsAwayResult } from '@/engine/clone/jumpsAway';
import type { BlueprintKind } from '@/engine/blueprintKind';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { formatUnitVolume } from '@/lib/volume';
import type { Translate } from '@/lib/translate';
import type { AskEstimateFigure } from './assetAskFigure';
import {
  BlueprintBadge,
  CharacterBadge,
  JumpsAwayText,
  SecurityValue,
  SortColumnButton,
  ValueFigure,
} from './assetBrowserRows';
import type { AssetSort, AssetSortColumn } from './assetSortPreference';

const NAME_CELL = 'min-w-0 flex-[4_1_0]';
const LOCATION_CELL = 'min-w-0 flex-[5_1_0]';
const CHARACTER_CELL = 'w-28 shrink-0';
const FIGURE_CELL = 'shrink-0 text-right whitespace-nowrap tabular-nums';
const SECURITY_CELL = cx(FIGURE_CELL, 'w-12');
const JUMPS_CELL = cx(FIGURE_CELL, 'w-20');
const QUANTITY_CELL = cx(FIGURE_CELL, 'w-20');
const VOLUME_CELL = cx(FIGURE_CELL, 'hidden w-24 xl:block');
const VALUE_CELL = cx(FIGURE_CELL, 'w-20');
const MENU_CELL = 'flex w-7 shrink-0 justify-end';

export function SearchColumnLabels({
  showCharacter,
  sort,
  onSort,
  t,
}: {
  showCharacter: boolean;
  sort: AssetSort;
  onSort: (column: AssetSortColumn) => void;
  t: Translate;
}) {
  const column = (id: AssetSortColumn, label: string, cellClass: string) => (
    <SortColumnButton
      id={id}
      label={label}
      sort={sort}
      onSort={onSort}
      className={cx(
        cellClass,
        cellClass.includes(FIGURE_CELL) && 'justify-end',
        id !== 'volume' && 'uppercase'
      )}
      t={t}
    />
  );
  return (
    <div
      data-testid="search-column-labels"
      className={cx(
        eyebrowClassName,
        'sticky top-0 z-10 flex items-center gap-2.5 border-b border-line bg-panel-2 px-3 py-1'
      )}
    >
      {column('name', t('assets.sort.name'), NAME_CELL)}
      {column('location', t('assets.myShips.columns.location'), LOCATION_CELL)}
      {showCharacter && column('character', t('assets.myShips.columns.character'), CHARACTER_CELL)}
      {column('security', t('assets.myShips.columns.security'), SECURITY_CELL)}
      {column('jumps', t('assets.myShips.columns.jumps'), JUMPS_CELL)}
      {column('quantity', t('assets.columns.quantity'), QUANTITY_CELL)}
      {column(
        'volume',
        t('assets.columns.volume'),
        VOLUME_CELL.replace('xl:block', 'xl:inline-flex')
      )}
      {column('value', t('assets.sort.value'), VALUE_CELL)}
      <span className={MENU_CELL} />
    </div>
  );
}

export interface SearchResultRowProps {
  layout: 'table' | 'card';
  typeId: number;
  name: string;
  gameName?: string;
  packaged: boolean;
  quantity: number;
  unitVolume: number | undefined;
  value: number;
  valueHint?: string;
  askEstimate?: AskEstimateFigure;
  trail: readonly string[];
  stationHref: string;
  stationId: number | null;
  security: number | null | undefined;
  jumps: JumpsAwayResult | undefined;
  href: string;
  characterBadge: string | null;
  ownerName?: string;
  showCharacter: boolean;
  blueprintKind?: BlueprintKind | null;
  wrap: (children: ReactElement) => ReactElement;
  turnIn?: ReactNode;
  t: Translate;
}

const wrapText = '[overflow-wrap:anywhere]';

export function SearchResultRow(props: SearchResultRowProps) {
  const { layout, name, gameName, href, wrap } = props;
  return (
    <div className={cx('border-b border-line', rowInteractiveClassName)}>
      {wrap(
        <div className="relative">
          <Link
            to={href}
            aria-label={gameName === undefined ? name : `${gameName}, ${name}`}
            className={cx('absolute inset-0', focusRingInsetClassName)}
          />
          {layout === 'table' ? <TableCells {...props} /> : <CardLines {...props} />}
        </div>
      )}
    </div>
  );
}

function Jumps({ jumps, stationId, className, t }: SearchResultRowProps & { className?: string }) {
  if (jumps?.kind === 'known' && jumps.jumps === 0) return <span>{t('assets.myShips.here')}</span>;
  return (
    <JumpsAwayText
      result={jumps}
      t={t}
      locationId={stationId ?? undefined}
      linkClassName={cx('relative z-10', className)}
    />
  );
}

function Tags({ blueprintKind, packaged, t }: SearchResultRowProps) {
  return (
    <>
      {blueprintKind && <BlueprintBadge kind={blueprintKind} t={t} />}
      {packaged && (
        <Pill tone="warning" className="ml-1.5 shrink-0">
          {t('assets.myShips.packaged')}
        </Pill>
      )}
    </>
  );
}

function Owner({ characterBadge }: SearchResultRowProps) {
  if (!characterBadge) return null;
  return (
    <span className="inline-block">
      <CharacterBadge characterName={characterBadge} />
    </span>
  );
}

function Value({ value, valueHint, askEstimate, turnIn, t }: SearchResultRowProps) {
  return (
    <>
      <span className={value === 0 ? 'text-text-faint' : 'text-isk-pos'}>
        <ValueFigure value={value} hint={valueHint} ask={askEstimate} t={t} />
      </span>
      {turnIn && <span className="relative z-10">{turnIn}</span>}
    </>
  );
}

function TableCells(props: SearchResultRowProps) {
  const { typeId, name, gameName, ownerName, showCharacter, t } = props;
  const { trail, stationHref, stationId, security, quantity, unitVolume } = props;
  const [station, ...inside] = trail;
  return (
    <div className="flex min-h-10 items-center gap-2.5 px-3 py-1.5 text-xs">
      <span className={cx(NAME_CELL, 'flex items-center gap-2.5')}>
        <TypeIcon typeId={typeId} size={32} className="h-6 w-6 shrink-0" />
        <span className={cx('min-w-0', wrapText)}>
          <span className="text-sm font-medium">{gameName ?? name}</span>
          {gameName !== undefined && <span className="ml-1.5 text-text-dim">{name}</span>}
          <Tags {...props} />
          {!showCharacter && <Owner {...props} />}
        </span>
      </span>
      <span className={cx(LOCATION_CELL, wrapText)}>
        {stationId === null ? (
          station
        ) : (
          <Link to={stationHref} className={entityLinkClassName('relative z-10')}>
            {station}
          </Link>
        )}
        {inside.length > 0 && <span className="text-text-dim"> › {inside.join(' › ')}</span>}
      </span>
      {showCharacter && (
        <span className={cx(CHARACTER_CELL, wrapText, 'text-text-dim')}>{ownerName}</span>
      )}
      <span className={SECURITY_CELL}>
        <SecurityValue security={security} />
      </span>
      <span className={JUMPS_CELL}>
        <Jumps {...props} />
      </span>
      <span className={QUANTITY_CELL}>×{formatCount(quantity)}</span>
      <span className={cx(VOLUME_CELL, 'text-text-dim')}>
        {unitVolume === undefined ? t('assets.unknownValue') : formatUnitVolume(unitVolume)}
      </span>
      <span className={VALUE_CELL}>
        <Value {...props} />
      </span>
      <span className={cx(MENU_CELL, 'relative z-10')}>
        <RowMoreActions />
      </span>
    </div>
  );
}

function CardLines(props: SearchResultRowProps) {
  const { typeId, name, gameName, trail, security, jumps, quantity } = props;
  return (
    <div className="flex min-h-16 items-center gap-2.5 py-2 pl-3">
      <TypeIcon typeId={typeId} size={32} className="h-8 w-8 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-baseline gap-2">
          <span className={cx('min-w-0 flex-1', wrapText)}>
            <span className="text-sm font-medium">{gameName ?? name}</span>
            {gameName !== undefined && <span className="ml-1.5 text-xs text-text-dim">{name}</span>}
            <Tags {...props} />
            <Owner {...props} />
          </span>
          <span className="shrink-0 text-sm tabular-nums">×{formatCount(quantity)}</span>
        </span>
        <span className="flex items-baseline gap-2 text-[0.6875rem] text-text-dim">
          <span className={cx('min-w-0 flex-1', wrapText)}>
            <SecurityValue security={security} />
            {jumps && (
              <>
                {' '}
                <Jumps {...props} className="-my-1.5 py-1.5" />
                {' · '}
              </>
            )}{' '}
            {trail.join(' › ')}
          </span>
          <span className="shrink-0 tabular-nums">
            <Value {...props} />
          </span>
        </span>
      </span>
      <span className="relative z-10 shrink-0 px-2">
        <RowMoreActions />
      </span>
    </div>
  );
}
