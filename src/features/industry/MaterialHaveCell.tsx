import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { HaveCell } from './EditableCell';
import { NotApplicable } from './NotApplicable';
import type { OwnedStockDetection } from './ownedStockDetection';
import { StockWhere } from './StockWhere';

export function BlueprintHave({ remainingQuantity }: { remainingQuantity: number }) {
  const { t } = useTranslation();
  return remainingQuantity === 0 ? (
    <span className="text-[0.6875rem] text-text-dim">
      {t('industry.blueprintAcquisitionOwned')}
    </span>
  ) : (
    <NotApplicable />
  );
}

export function MaterialHaveCell({
  typeID,
  detection,
  ...cellProps
}: Omit<ComponentProps<typeof HaveCell>, 'quietPencil'> & {
  typeID: number;
  detection: OwnedStockDetection | undefined;
}) {
  return (
    <span className="inline-flex items-center justify-end gap-0.5">
      {detection && cellProps.cell.editing !== cellProps.id && (
        <StockWhere
          trigger="pin"
          detection={detection}
          typeID={typeID}
          materialName={cellProps.name}
        />
      )}
      <HaveCell {...cellProps} quietPencil />
    </span>
  );
}
