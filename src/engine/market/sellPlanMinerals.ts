import { reprocessingYield } from '@/engine/industry/reprocessing';
import type { AppraisalItem } from './appraisal';
import type { MaterialToBuy } from './appraisalBlueprints';

export interface ProducedMineral {
  mineral: AppraisalItem;
  kept: number;
}

export function sellPlanMineralLedger(
  pasted: readonly AppraisalItem[],
  needs: readonly MaterialToBuy[],
  nameOf: ((typeId: number) => string | undefined) | null | undefined
) {
  const pastedByType = new Map(pasted.map((item) => [item.typeId, item]));
  const needed = new Map(needs.map((material) => [material.typeId, material.quantity]));
  const produced = new Map<number, AppraisalItem>();

  function outputsOf({ refine, quantity }: AppraisalItem): AppraisalItem[] {
    const detail = refine?.detail;
    if (!detail) return [];
    const { portionSize, materials, efficiency } = detail;
    const { outputs } = reprocessingYield({
      portionSize,
      materials,
      efficiency,
      units: quantity,
    });
    return outputs.map((output) => {
      const own = pastedByType.get(output.typeId);
      return {
        typeId: output.typeId,
        name: own?.name ?? nameOf?.(output.typeId) ?? String(output.typeId),
        quantity: output.quantity,
        buy: own ? own.buy : (detail.materialPrices[output.typeId] ?? null),
        sell: own ? own.sell : (detail.materialSellPrices?.[output.typeId] ?? null),
        sellIsOwn: own ? own.sellIsOwn : detail.ownSellTypeIds?.includes(output.typeId),
      };
    });
  }

  const producedOf = (typeId: number) => produced.get(typeId)?.quantity ?? 0;

  return {
    outputsOf,
    spareOf: (item: AppraisalItem) =>
      outputsOf(item).filter(
        ({ typeId, quantity }) => producedOf(typeId) + quantity > (needed.get(typeId) ?? 0)
      ),
    add(item: AppraisalItem) {
      for (const output of outputsOf(item)) {
        const quantity = producedOf(output.typeId) + output.quantity;
        produced.set(output.typeId, { ...output, quantity });
      }
    },
    settle(): { minerals: ProducedMineral[]; toBuy: MaterialToBuy[] } {
      const keptOf = (typeId: number) => Math.min(needed.get(typeId) ?? 0, producedOf(typeId));
      return {
        minerals: [...produced.values()].map((mineral) => ({
          mineral,
          kept: keptOf(mineral.typeId),
        })),
        toBuy: needs.flatMap((material) => {
          const quantity = material.quantity - keptOf(material.typeId);
          if (quantity <= 0) return [];
          return [{ ...material, quantity, cost: (material.cost * quantity) / material.quantity }];
        }),
      };
    },
  };
}
