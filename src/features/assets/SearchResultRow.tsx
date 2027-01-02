import { useId, type ReactElement, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { InfoTooltip, IskAmount, RowMoreActions, TypeIcon } from '@/components/ui';
import {
  focusRingInsetClassName,
  hitAreaBelowClassName,
  rowInteractiveClassName,
} from '@/components/ui/controlStyles';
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
  CharacterBadge,
  JumpsAwayText,
  PackagedPill,
  SecurityValue,
  SortColumnButton,
  ValueFigure,
  VsMedianFigure,
} from './assetBrowserRows';
import { BlueprintBadge } from './BlueprintBadge';
import type { AssetSort, AssetSortColumn } from './assetSortPreference';

const NAME_CELL = 'min-w-0 flex-[4_1_0]';
const LOCATION_CELL = 'min-w-0 flex-[5_1_0]';
const CHARACTER_CELL = 'w-28 shrink-0';
const FIGURE_CELL = 'shrink-0 text-right whitespace-nowrap tabular-nums';
const SECURITY_CELL = cx(FIGURE_CELL, 'w-12');
const JUMPS_CELL = cx(FIGURE_CELL, 'w-20');
const QUANTITY_CELL = cx(FIGURE_CELL, 'w-20');
const VOLUME_CELL = cx(FIGURE_CELL, 'w-24');
const VALUE_CELL = cx(FIGURE_CELL, 'w-20');
const VS90D_CELL = cx(FIGURE_CELL, 'w-20');
const PAID_CELL = cx(FIGURE_CELL, 'w-28');
const MENU_CELL = 'flex w-7 shrink-0 justify-end';

export function SearchColumnLabels({
  showCharacter,
  showVolume,
  showPaid = false,
  sort,
  onSort,
  t,
}: {
  showCharacter: boolean;
  showVolume: boolean;
  showPaid?: boolean;
  sort: AssetSort;
  onSort: (column: AssetSortColumn) => void;
  t: Translate;
}) {
  const text = (id: AssetSortColumn, label: string, className: string) => (
    <SortColumnButton
      id={id}
      label={label}
      sort={sort}
      onSort={onSort}
      className={cx(className, id !== 'volume' && 'uppercase')}
      t={t}
    />
  );
  const figure = (id: AssetSortColumn, label: string, className: string) =>
    text(id, label, cx(className, 'justify-end'));
  return (
    <div
      data-testid="search-column-labels"
      className={cx(
        eyebrowClassName,
        'sticky top-0 z-10 flex items-center gap-2.5 border-b border-line bg-panel-2 px-3 py-1'
      )}
    >
      {text('name', t('assets.sort.name'), NAME_CELL)}
      {text('location', t('assets.myShips.columns.location'), LOCATION_CELL)}
      {showCharacter && text('character', t('assets.myShips.columns.character'), CHARACTER_CELL)}
      {figure('security', t('assets.myShips.columns.security'), SECURITY_CELL)}
      {figure('jumps', t('assets.myShips.columns.jumps'), JUMPS_CELL)}
      {figure('quantity', t('assets.columns.quantity'), QUANTITY_CELL)}
      {showVolume && figure('volume', t('assets.columns.volume'), VOLUME_CELL)}
      {figure('value', t('assets.sort.value'), VALUE_CELL)}
      {figure('vs90d', t('assets.sort.vs90d'), VS90D_CELL)}
      {showPaid && (
        <span className={cx(PAID_CELL, 'flex items-center justify-end gap-1.5 uppercase')}>
          {t('assets.columns.cost')}
          <InfoTooltip
            label={t('assets.columns.costAria')}
            content={t('assets.columns.costHelp')}
            glyph="info"
          />
        </span>
      )}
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
  vs90d?: number;
  showPaid?: boolean;
  paidEach?: number;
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
  showVolume: boolean;
  blueprintKind?: BlueprintKind | null;
  wrap: (children: ReactElement) => ReactElement;
  turnIn?: ReactNode;
  t: Translate;
}

const wrapText = '[overflow-wrap:anywhere]';

export function SearchResultRow(props: SearchResultRowProps) {
  const { layout, name, gameName, href, wrap } = props;
  const placeId = useId();
  return (
    <div className={cx('border-b border-line', rowInteractiveClassName)}>
      {wrap(
        <div className="relative">
          <Link
            to={href}
            aria-label={gameName === undefined ? name : `${gameName}, ${name}`}
            aria-describedby={placeId}
            className={cx('absolute inset-0', focusRingInsetClassName)}
          />
          {layout === 'table' ? (
            <TableCells {...props} placeId={placeId} />
          ) : (
            <CardLines {...props} placeId={placeId} />
          )}
        </div>
      )}
    </div>
  );
}

type RowPart<K extends keyof SearchResultRowProps> = Pick<SearchResultRowProps, K | 't'>;
type LayoutProps = SearchResultRowProps & { placeId: string };

function Jumps({
  jumps,
  stationId,
  className,
  t,
}: RowPart<'jumps' | 'stationId'> & { className?: string }) {
  return (
    <JumpsAwayText
      result={jumps}
      t={t}
      locationId={stationId ?? undefined}
      linkClassName={cx('relative z-10', className)}
      hereAtZero
    />
  );
}

function Tags({ blueprintKind, packaged, t }: RowPart<'blueprintKind' | 'packaged'>) {
  return (
    <>
      {blueprintKind && <BlueprintBadge kind={blueprintKind} t={t} />}
      {packaged && <PackagedPill t={t} className="ml-1.5" />}
    </>
  );
}

function Owner({ characterBadge }: Pick<SearchResultRowProps, 'characterBadge'>) {
  if (!characterBadge) return null;
  return (
    <span className="inline-block">
      <CharacterBadge characterName={characterBadge} />
    </span>
  );
}

function Value({
  value,
  valueHint,
  askEstimate,
  turnIn,
  t,
}: RowPart<'value' | 'valueHint' | 'askEstimate' | 'turnIn'>) {
  return (
    <>
      <span className={cx('relative z-10', value === 0 ? 'text-text-faint' : 'text-isk-pos')}>
        <ValueFigure value={value} hint={valueHint} ask={askEstimate} t={t} />
      </span>
      {turnIn && <span className="relative z-10">{turnIn}</span>}
    </>
  );
}

function TableCells(props: LayoutProps) {
  const { typeId, name, gameName, ownerName, showCharacter, showVolume, t } = props;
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
          {!showCharacter && <Owner characterBadge={props.characterBadge} />}
        </span>
      </span>
      <span id={props.placeId} className={cx(LOCATION_CELL, wrapText)}>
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
      {showVolume && (
        <span className={cx(VOLUME_CELL, 'text-text-dim')}>
          {unitVolume === undefined ? t('assets.unknownValue') : formatUnitVolume(unitVolume)}
        </span>
      )}
      <span className={VALUE_CELL}>
        <Value {...props} />
      </span>
      <span className={VS90D_CELL}>
        {props.vs90d !== undefined && (
          <span className="relative z-10">
            <VsMedianFigure pct={props.vs90d} t={t} />
          </span>
        )}
      </span>
      {props.showPaid && (
        <span className={cx(PAID_CELL, 'text-text-dim')}>
          {props.paidEach !== undefined && (
            <span className="relative z-10">
              <IskAmount value={props.paidEach} /> {t('assets.cost.each')}
            </span>
          )}
        </span>
      )}
      <span className={cx(MENU_CELL, 'relative z-10')}>
        <RowMoreActions />
      </span>
    </div>
  );
}

function CardLines(props: LayoutProps) {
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
            <Owner characterBadge={props.characterBadge} />
          </span>
          <span className="shrink-0 text-sm tabular-nums">×{formatCount(quantity)}</span>
        </span>
        <span className="flex items-baseline gap-2 text-[0.6875rem] text-text-dim">
          <span className={cx('min-w-0 flex-1', wrapText)}>
            <SecurityValue security={security} />
            {jumps && (
              <>
                {' '}
                <Jumps {...props} className={hitAreaBelowClassName} />
                {' · '}
              </>
            )}{' '}
            <span id={props.placeId}>{trail.join(' › ')}</span>
          </span>
          {props.vs90d !== undefined && (
            <span className="relative z-10 shrink-0 tabular-nums">
              <VsMedianFigure pct={props.vs90d} t={props.t} /> {props.t('assets.sort.vs90d')}
            </span>
          )}
          <span className="shrink-0 tabular-nums">
            <Value {...props} />
          </span>
        </span>
        {props.paidEach !== undefined && (
          <span className="relative z-10 text-[0.6875rem] text-text-dim tabular-nums">
            {props.t('assets.columns.cost')} <IskAmount value={props.paidEach} />{' '}
            {props.t('assets.cost.each')}
          </span>
        )}
      </span>
      <span className="relative z-10 shrink-0 px-2">
        <RowMoreActions />
      </span>
    </div>
  );
}
