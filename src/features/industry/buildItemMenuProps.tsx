import type { ReactNode } from 'react';
import {
  ItemContextMenu,
  ItemMoreActions,
  type ItemActionsFor,
  type ItemMenuFor,
} from '@/features/market/ItemContextMenu';
import { BpcSourcingMenuItem } from './BpcSourcingMenuItem';
import { nameForType, type BlueprintCatalog } from './blueprintCatalog';

export function buildItemMenuProps(
  catalog: BlueprintCatalog,
  onSearchBpcSourcing?: (blueprintTypeID: number) => void
): {
  itemMenuFor: ItemMenuFor;
  itemActionsFor: ItemActionsFor;
} {
  const menuProps = (typeId: number, rowItems?: ReactNode) => {
    const blueprintTypeID = catalog.byProductTypeID.get(typeId)?.blueprintTypeID ?? null;
    const sourcingBlueprint = catalog.byBlueprintTypeID.has(typeId) ? typeId : blueprintTypeID;
    return {
      typeId,
      itemName: nameForType(catalog, typeId),
      blueprintTypeID,
      hideBuildPlan: true,
      hideCompare: true,
      extraItems: (
        <>
          {onSearchBpcSourcing && sourcingBlueprint !== null && (
            <BpcSourcingMenuItem
              blueprintTypeID={sourcingBlueprint}
              onSearch={onSearchBpcSourcing}
            />
          )}
          {rowItems}
        </>
      ),
    };
  };

  const itemMenuFor: ItemMenuFor = (typeId, trigger, extraItems) => (
    <ItemContextMenu {...menuProps(typeId, extraItems)}>{trigger}</ItemContextMenu>
  );

  const itemActionsFor: ItemActionsFor = (
    typeId,
    { bordered = false, extraItems, onCloseAutoFocus } = {}
  ) => (
    <ItemMoreActions
      variant={bordered ? 'ghost' : undefined}
      size={bordered ? 'sm' : undefined}
      onCloseAutoFocus={onCloseAutoFocus}
      {...menuProps(typeId, extraItems)}
    />
  );

  return { itemMenuFor, itemActionsFor };
}
