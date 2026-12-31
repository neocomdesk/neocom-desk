import { useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { DepthPrice } from '@/engine/industry/depthPrice';
import type { MaterialSourcingMap } from '@/engine/industry/types';
import { cx } from '@/lib/cx';
import { formatIskCompact, maskIsk } from '@/lib/isk';
import { formatCount } from '@/lib/formatCount';
import { DepthPriceMark } from './DepthPriceLine';
import { EditableValue, MenuItem } from '@/components/ui';
import { useOpenAfterMenu } from '@/components/ui/useOpenAfterMenu';
import type { ItemActionsFor } from '@/features/market/ItemContextMenu';
import { whenFocusLeaves } from './focusLeaves';
import { acquisitionTierLabel, materialRowState } from './materialRow';
import type { MaterialTableRow } from './subBuildPlan';

interface PhonePriceProps {
  material: MaterialTableRow;
  sourcing: MaterialSourcingMap | undefined;
  pricesReady: boolean;
  nameFor: (typeID: number) => string;
  depth: DepthPrice | undefined;
  editing: boolean;
  onEdit: (seed?: string) => void;
  onStopEditing: () => void;
  refocus: boolean;
  onRefocused: () => void;
  field: (autoFocus: boolean) => ReactNode;
}

function PhonePrice({
  material,
  sourcing,
  pricesReady,
  nameFor,
  depth,
  editing,
  onEdit,
  onStopEditing,
  refocus,
  onRefocused,
  field,
}: PhonePriceProps) {
  const { t } = useTranslation();
  const state = materialRowState(material, sourcing, pricesReady);
  if (editing || state.unitPrice === null) {
    return <span onBlur={whenFocusLeaves(onStopEditing)}>{field(editing)}</span>;
  }
  const overridden = state.priceSource === 'override';
  const shownDepth = overridden ? undefined : depth;
  return (
    <span className="inline-flex items-center">
      {shownDepth && <DepthPriceMark depth={shownDepth} />}
      <EditableValue
        label={t('industry.editPriceFor', { material: nameFor(material.typeID) })}
        onEdit={onEdit}
        focusOnMount={refocus}
        onFocused={onRefocused}
        className={cx('text-xs', overridden ? 'text-accent' : 'text-text')}
      >
        {t('industry.errands.atPrice', { price: maskIsk(state.unitPrice) })}
        {overridden && (
          <span className="ml-1.5 text-[0.6875rem]">{t('industry.priceSourceOverride')}</span>
        )}
      </EditableValue>
    </span>
  );
}

interface MaterialsPhoneRowProps {
  material: MaterialTableRow;
  sourcing: MaterialSourcingMap | undefined;
  pricesReady: boolean;
  nameFor: (typeID: number) => string;
  depth: DepthPrice | undefined;
  savings: number | null;
  editingHave: boolean;
  editingPrice: boolean;
  onEditHave: (seed?: string) => void;
  onStopEditingHave: () => void;
  onEditPrice: (seed?: string) => void;
  onStopEditingPrice: () => void;
  refocusHave: boolean;
  refocusPrice: boolean;
  onRefocused: () => void;
  name: ReactNode;
  total: ReactNode;
  where: ReactNode;
  stockNotes: ReactNode;
  suggestion: ReactNode;
  itemActionsFor?: ItemActionsFor;
  menuItems: ReactNode;
  haveField: ReactNode;
  priceField: (autoFocus: boolean) => ReactNode;
  unpricedField: ReactNode;
}

export function MaterialsPhoneRow({
  material,
  sourcing,
  pricesReady,
  nameFor,
  depth,
  savings,
  editingHave,
  editingPrice,
  onEditHave,
  onStopEditingHave,
  onEditPrice,
  onStopEditingPrice,
  refocusHave,
  refocusPrice,
  onRefocused,
  name,
  total,
  where,
  stockNotes,
  suggestion,
  itemActionsFor,
  menuItems,
  haveField,
  priceField,
  unpricedField,
}: MaterialsPhoneRowProps) {
  const { t } = useTranslation();
  const building = material.subBuilds.length > 0;
  const tier = material.acquisitionTier;
  const ownedBlueprint = tier !== undefined && material.remainingQuantity === 0;
  const fullyOwned = !tier && !building && material.remainingQuantity === 0;
  const owned = sourcing?.[material.typeID]?.ownedQuantity ?? 0;
  const [haveShown, setHaveShown] = useState(false);
  const afterMenu = useOpenAfterMenu();
  const showHave =
    !tier && (!itemActionsFor || owned > 0 || editingHave || refocusHave || haveShown);
  const price = (
    <PhonePrice
      material={material}
      sourcing={sourcing}
      pricesReady={pricesReady}
      nameFor={nameFor}
      depth={depth}
      editing={editingPrice}
      onEdit={onEditPrice}
      onStopEditing={onStopEditingPrice}
      refocus={refocusPrice}
      onRefocused={onRefocused}
      field={priceField}
    />
  );
  const editHaveItem = !tier && (
    <MenuItem
      onSelect={() =>
        afterMenu.run(
          () => {
            setHaveShown(true);
            onEditHave();
          },
          { keepFocus: true }
        )
      }
    >
      {t('industry.errands.editHave')}
    </MenuItem>
  );
  return (
    <li
      className={cx(
        'flex flex-col border-b border-line px-2 py-1 last:border-b-0',
        ownedBlueprint && 'opacity-80'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold">{name}</span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums">
          {ownedBlueprint ? (
            <span className="text-[0.6875rem] leading-5 font-bold tracking-widest text-blueprint-copy uppercase">
              {t('industry.blueprintAcquisitionOwned')}
            </span>
          ) : (
            total
          )}
          {itemActionsFor?.(material.typeID, {
            extraItems: (
              <>
                {editHaveItem}
                {menuItems}
              </>
            ),
            onCloseAutoFocus: afterMenu.onCloseAutoFocus,
          })}
        </span>
      </div>

      <div className="flex min-h-9 flex-wrap items-center gap-x-3 text-xs text-text-dim tabular-nums">
        {building ? (
          <>
            <span>
              {t('industry.errands.needQuantity', { quantity: formatCount(material.quantity) })}
            </span>
            {savings !== null ? (
              <span className="text-success">
                {t('industry.errands.saves', { amount: formatIskCompact(savings) })}
              </span>
            ) : (
              material.unpriced && unpricedField
            )}
          </>
        ) : tier ? (
          <>
            <span className="text-[0.6875rem]">{acquisitionTierLabel(t, tier)}</span>
            {!ownedBlueprint && price}
          </>
        ) : (
          !fullyOwned && (
            <span className="inline-flex flex-wrap items-center gap-x-1">
              <span>
                <Trans
                  i18nKey="industry.errands.buyQuantity"
                  values={{ quantity: formatCount(material.remainingQuantity) }}
                  components={{ b: <span className="font-semibold text-text" /> }}
                />
              </span>
              {price}
            </span>
          )
        )}
        {showHave && (
          <span className="inline-flex items-center gap-1">
            {t('industry.errands.haveColumn')}
            {editingHave ? (
              <span className="w-28" onBlur={whenFocusLeaves(onStopEditingHave)}>
                {haveField}
              </span>
            ) : (
              <EditableValue
                label={t('industry.errands.editHaveFor', { material: nameFor(material.typeID) })}
                onEdit={onEditHave}
                focusOnMount={refocusHave}
                onFocused={onRefocused}
                className={owned > 0 ? 'text-accent' : 'text-text-dim'}
              >
                {formatCount(owned)}
              </EditableValue>
            )}
          </span>
        )}
        <span className="ml-auto inline-flex items-center gap-2 empty:hidden">
          {where}
          {suggestion}
        </span>
      </div>
      {stockNotes}
    </li>
  );
}
