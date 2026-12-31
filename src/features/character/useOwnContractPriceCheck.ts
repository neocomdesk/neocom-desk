import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  contractLineBlueprintKind,
  isUnpricedBlueprint,
  type UnpricedBlueprintKind,
} from '@/engine/blueprintKind';
import type { PriceCheckLine } from '@/engine/contracts/contractPriceCheck';
import { PLEX_TYPE_ID } from '@/engine/contracts/contractOffers';
import { isActiveContractStatus } from '@/engine/contracts/contractStatus';
import { usePlexPrice } from '@/features/market/plexPrice';
import type { Contract, ContractItem } from '@/esi/endpoints';
import {
  useContractPriceCheck,
  type ContractPriceCheckView,
} from '@/features/contracts/useContractPriceCheck';
import type { PriceBasisChoice } from '@/features/contracts/contractPrices';
import type { TradeHub } from '@/market/hubs';

export function ownContractAskingPrice(contract: Contract): number {
  if ((contract.buyout ?? 0) > 0) return contract.buyout!;
  return (contract.price ?? 0) > 0 ? contract.price! : 0;
}

interface OwnContractLine extends PriceCheckLine {
  unpriceableKind?: UnpricedBlueprintKind;
}

function toLine(item: ContractItem, copyableBlueprintIds: ReadonlySet<number>): OwnContractLine {
  const kind = contractLineBlueprintKind(item, copyableBlueprintIds);
  return {
    typeId: item.type_id,
    quantity: item.quantity,
    ...(isUnpricedBlueprint(kind) ? { unpriceable: true, unpriceableKind: kind } : {}),
  };
}

function whollyUnpriceable(lines: readonly OwnContractLine[]): UnpricedBlueprintKind | null {
  if (lines.length === 0 || lines.some((line) => !line.unpriceable)) return null;
  return lines.some((line) => line.unpriceableKind === 'unstated') ? 'unstated' : 'copy';
}

export function useOwnContractPriceCheck({
  contract,
  items,
  copyableBlueprintIds,
  hub,
  isAbyssalType,
}: {
  contract: Contract;
  items: readonly ContractItem[] | undefined;
  copyableBlueprintIds: ReadonlySet<number>;
  hub: TradeHub;
  isAbyssalType?: (typeId: number) => boolean;
}): ContractPriceCheckView | null {
  const { t } = useTranslation();
  const asking = ownContractAskingPrice(contract);
  const day = contract.date_issued.slice(0, 10);
  const over = !isActiveContractStatus(contract.status);

  const lines = useMemo(() => {
    const abyssal = (item: ContractItem) => isAbyssalType?.(item.type_id) ?? false;
    const line = (item: ContractItem) => toLine(item, copyableBlueprintIds);
    const all = items ?? [];
    return {
      included: all.filter((i) => i.is_included && !abyssal(i)).map(line),
      requested: all.filter((i) => !i.is_included && !abyssal(i)).map(line),
      anyIncluded: all.some((i) => i.is_included),
    };
  }, [items, copyableBlueprintIds, isAbyssalType]);

  const basis = useMemo<PriceBasisChoice>(
    () => (over ? { kind: 'day', date: day } : { kind: 'live' }),
    [over, day]
  );

  const hasPlex =
    !over && [...lines.included, ...lines.requested].some((line) => line.typeId === PLEX_TYPE_ID);
  const plexPrice = usePlexPrice(hasPlex);
  const sellOverrides = useMemo(
    () => (plexPrice === null ? undefined : new Map([[PLEX_TYPE_ID, plexPrice]])),
    [plexPrice]
  );

  const comparable =
    items !== undefined && lines.anyIncluded && (lines.requested.length > 0 || asking > 0);
  const unpriceableSide = [lines.included, lines.requested].find(whollyUnpriceable) ?? [];
  const unpriceable = whollyUnpriceable(unpriceableSide);

  const check = useContractPriceCheck({
    identity: String(contract.contract_id),
    enabled: comparable && unpriceable === null,
    included: lines.included,
    requested: lines.requested,
    asking,
    basis,
    hub,
    hubArea: 'contracts',
    defaultSide: 'buy',
    sellOverrides,
  });
  if (!comparable || unpriceable === null) return check;
  return {
    heading: t(
      over ? 'contractDetail.priceCheckHeadingPlain' : 'contractDetail.priceCheckHeadingBpcNone'
    ),
    rows: [],
    busy: false,
    message:
      unpriceable === 'copy'
        ? t('contractDetail.priceCheckCopyNotPriced')
        : t(
            unpriceableSide.length === 1
              ? 'contractDetail.priceCheckBlueprintUnstated'
              : 'contractDetail.priceCheckBlueprintsUnstated'
          ),
  };
}
