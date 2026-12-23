import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { IskAmount, Panel, TypeIcon } from '@/components/ui';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { ItemContextMenu } from '@/features/market/ItemContextMenu';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { Tier } from '../page/parts';
import { piPlanProductHref } from '../piPlanLink';
import { type PiNames } from '../piText';
import { ChainDiagram, ChainList } from './ChainDiagram';
import { GoalShortLine, type OfferChoice } from './GoalShortLine';
import type { ChainTreeNode, GoalShortfall, MapFigure, ProductRecipe } from './mapPageView';
import type { MapTier } from './mapModel';

export interface ProductDetailProps {
  typeId: number;
  tier: MapTier;
  where: string;
  figure: MapFigure;
  priced: boolean;
  tree: ChainTreeNode;
  wanted: boolean;
  partial: boolean;
  recipe: ProductRecipe | null;
  shortfall: GoalShortfall | null;
  choices: readonly OfferChoice[];
  usedIn: readonly number[];
  names: PiNames;
  onSelect: (typeId: number) => void;
  focusOnMount: boolean;
}

function HeaderFigure({ figure, priced }: { figure: MapFigure; priced: boolean }) {
  const { t } = useTranslation();
  if (!priced || figure.kind === 'raw' || figure.kind === 'several-planets') return null;
  if (figure.kind !== 'one-planet' && figure.kind !== 'estimate') {
    const label =
      figure.kind === 'pending'
        ? 'piMap.page.pending'
        : figure.kind === 'unpriced'
          ? 'piMap.page.unpriced'
          : 'piMap.page.noFit';
    return <p className="shrink-0 text-xs text-text-dim">{t(label)}</p>;
  }
  return (
    <p className="max-w-28 shrink-0 text-right">
      <IskAmount
        value={figure.iskPerDay}
        decimals={0}
        className="text-base font-semibold tabular-nums"
      />
      <span className="block text-[0.6875rem] text-text-dim">
        {t(figure.kind === 'estimate' ? 'piMap.page.estimateUnit' : 'piMap.page.colOnePlanet')}
      </span>
    </p>
  );
}

export function ProductDetail({
  typeId,
  tier,
  where,
  figure,
  priced,
  tree,
  wanted,
  partial,
  recipe,
  shortfall,
  choices,
  usedIn,
  names,
  onSelect,
  focusOnMount,
}: ProductDetailProps) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(focusOnMount ? null : typeId);
  useEffect(() => {
    if (shown.current === typeId) return;
    shown.current = typeId;
    if (!document.activeElement || document.activeElement === document.body) {
      heading.current?.focus({ preventScroll: true });
    }
  }, [typeId]);
  const name = names.type(typeId);
  const chain = { tree, wanted, partial, names, onSelect };

  return (
    <Panel className="min-w-0">
      <div className="flex items-start gap-3 pb-4">
        <TypeIcon typeId={typeId} size={64} width={48} height={48} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ItemContextMenu typeId={typeId} itemName={name}>
              <h3
                ref={heading}
                tabIndex={-1}
                className="rounded-xs text-base font-semibold focus-visible:outline-2 focus-visible:outline-accent"
              >
                {name}
              </h3>
            </ItemContextMenu>
            <Tier tier={tier} />
          </div>
          <p className="text-sm text-text-dim">{where}</p>
        </div>
        <HeaderFigure figure={figure} priced={priced} />
      </div>
      <ChainDiagram {...chain} />
      {tree.children.length > 0 && (
        <div data-testid="pi-chain-list" className="xl:hidden">
          <p className="text-xs text-text-dim">{t('piMap.detail.madeFrom')}</p>
          <ChainList {...chain} />
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 pt-3">
        <div className="min-w-0 space-y-2">
          <GoalShortLine shortfall={shortfall} choices={choices} partial={partial} names={names} />
          {recipe && (
            <p className="text-xs text-text-dim">
              {t('piMap.page.recipe', {
                inputs: recipe.inputs
                  .map((input) => `${formatCount(input.quantity)} ${names.type(input.typeId)}`)
                  .join(' + '),
                quantity: formatCount(recipe.quantity),
                product: name,
                minutes: recipe.cycleMinutes,
              })}
            </p>
          )}
        </div>
        {recipe && (
          <Link to={piPlanProductHref(typeId, search)} className={buttonClassName({ size: 'sm' })}>
            {t('piMap.page.plan')}
          </Link>
        )}
      </div>
      {usedIn.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs">
          <span className="text-text-dim">{t('piMap.page.usedIn')}</span>
          {usedIn.map((next) => (
            <ItemContextMenu key={next} typeId={next} itemName={names.type(next)}>
              <button
                type="button"
                onClick={() => onSelect(next)}
                className={cx(
                  'inline-flex min-h-7 items-center gap-1.5 rounded-xs px-1.5 text-accent touch:min-h-9',
                  rowInteractiveClassName,
                  focusRingInsetClassName
                )}
              >
                <TypeIcon typeId={next} size={32} width={20} height={20} />
                {names.type(next)}
              </button>
            </ItemContextMenu>
          ))}
        </div>
      )}
    </Panel>
  );
}
