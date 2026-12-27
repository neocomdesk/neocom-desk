import { listNetOf, type AppraisalItem, type AppraisalNetFees } from './appraisal';

export interface BlueprintBuild {
  product: {
    typeId: number;
    name: string;
    quantity: number;
    buy: number | null;
    sell: number | null;
  };
  materials: readonly { typeId: number; name: string; quantity: number; sell: number | null }[];
}

export type BlueprintLookup = (typeId: number) => BlueprintBuild | null;

export interface BlueprintLine {
  item: AppraisalItem;
  net: number;
  gain: number | null;
}

export interface MaterialToBuy {
  typeId: number;
  name: string;
  quantity: number;
  cost: number;
}

export interface BlueprintPlan {
  build: BlueprintLine[];
  contract: BlueprintLine[];
  keep: AppraisalItem[];
  rest: AppraisalItem[];
  toBuy: MaterialToBuy[];
}

function buildNetOf(
  { product, materials }: BlueprintBuild,
  runs: number,
  fees: AppraisalNetFees,
  pricePercent: number
): number | null {
  const revenue = listNetOf({ ...product, quantity: product.quantity * runs }, fees, pricePercent);
  if (revenue === null) return null;
  let cost = 0;
  for (const material of materials) {
    if (material.sell === null) return null;
    cost += (material.sell * material.quantity * runs * pricePercent) / 100;
  }
  return revenue - cost;
}

function ofQuantity(item: AppraisalItem, quantity: number): AppraisalItem {
  if (quantity === item.quantity) return item;
  const share = quantity / item.quantity;
  const { refine, buyWalk } = item;
  return {
    ...item,
    quantity,
    refine: refine && {
      ...refine,
      valueAtFullPrice: refine.valueAtFullPrice * share,
      sellValueAtFullPrice:
        refine.sellValueAtFullPrice === undefined ? undefined : refine.sellValueAtFullPrice * share,
    },
    buyWalk: buyWalk && { ...buyWalk, filled: Math.min(buyWalk.filled, quantity) },
  };
}

export function planBlueprints(
  items: readonly AppraisalItem[],
  lookup: BlueprintLookup,
  fees: AppraisalNetFees,
  pricePercent: number,
  clearOut: boolean
): BlueprintPlan {
  const plan: BlueprintPlan = { build: [], contract: [], keep: [], rest: [], toBuy: [] };
  const needed = new Map<number, { name: string; quantity: number; each: number }>();
  const others: AppraisalItem[] = [];

  for (const item of items) {
    if (!item.contractOnly || item.contractEach === undefined) {
      others.push(item);
      continue;
    }
    const contract = item.contractEach * item.quantity;
    const build = lookup(item.typeId);
    const built = build && buildNetOf(build, item.quantity, fees, pricePercent);
    if (clearOut || build === null || built === null || built <= contract) {
      const gain = built === null ? null : built - contract;
      plan.contract.push({ item, net: contract, gain });
      continue;
    }
    plan.build.push({ item, net: built, gain: built - contract });
    for (const { typeId, name, quantity, sell } of build.materials) {
      const total = (needed.get(typeId)?.quantity ?? 0) + quantity * item.quantity;
      needed.set(typeId, { name, quantity: total, each: ((sell ?? 0) * pricePercent) / 100 });
    }
  }

  for (const item of others) {
    const want = needed.get(item.typeId);
    const kept = Math.min(want?.quantity ?? 0, item.quantity);
    if (want) want.quantity -= kept;
    if (kept > 0) plan.keep.push(ofQuantity(item, kept));
    if (kept < item.quantity) plan.rest.push(ofQuantity(item, item.quantity - kept));
  }
  plan.toBuy = [...needed]
    .filter(([, { quantity }]) => quantity > 0)
    .map(([typeId, { name, quantity, each }]) => ({
      typeId,
      name,
      quantity,
      cost: quantity * each,
    }));
  return plan;
}
