import {
  listNetOf,
  refineFromDetail,
  type AppraisalItem,
  type AppraisalNetFees,
  type AppraisalRefine,
} from './appraisal';

export interface BlueprintBuild {
  product: {
    typeId: number;
    name: string;
    quantity: number;
    buy: number | null;
    sell: number | null;
    recentSale: number | null;
  };
  materials: readonly { typeId: number; name: string; quantity: number; sell: number | null }[];
  jobFee: number | null;
}

export type BlueprintLookup = (typeId: number) => BlueprintBuild | null;

export interface BlueprintLine {
  item: AppraisalItem;
  net: number;
  gain: number | null;
  sells?: { typeId: number; quantity: number };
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
  materialsCost: number;
}

function buildNetOf(
  { product, materials, jobFee }: BlueprintBuild,
  runs: number,
  fees: AppraisalNetFees,
  pricePercent: number
): number | null {
  const sell =
    product.sell === null || product.recentSale === null
      ? product.sell
      : Math.min(product.sell, product.recentSale);
  const quantity = product.quantity * runs;
  const revenue = listNetOf({ ...product, sell, quantity }, fees, pricePercent);
  if (revenue === null || jobFee === null) return null;
  let cost = jobFee * runs;
  for (const material of materials) {
    if (material.sell === null) return null;
    cost += material.sell * material.quantity * runs;
  }
  return revenue - cost;
}

function refineOfQuantity(refine: AppraisalRefine, from: number, to: number): AppraisalRefine {
  const { detail } = refine;
  const before = detail && refineFromDetail(from, detail, 0);
  const after = detail && refineFromDetail(to, detail, 0);
  const scaled = (value: number, was: number | undefined, is: number | undefined) =>
    was === undefined || is === undefined ? (value * to) / from : was > 0 ? (value * is) / was : 0;
  return {
    ...refine,
    unitsLeftOver: after?.unitsLeftOver ?? refine.unitsLeftOver,
    valueAtFullPrice: scaled(
      refine.valueAtFullPrice,
      before?.valueAtFullPrice,
      after?.valueAtFullPrice
    ),
    sellValueAtFullPrice:
      refine.sellValueAtFullPrice === undefined
        ? undefined
        : scaled(
            refine.sellValueAtFullPrice,
            before?.sellValueAtFullPrice,
            after?.sellValueAtFullPrice
          ),
  };
}

function ofQuantity(item: AppraisalItem, quantity: number): AppraisalItem {
  if (quantity === item.quantity) return item;
  const { refine, buyWalk } = item;
  return {
    ...item,
    quantity,
    refine: refine && refineOfQuantity(refine, item.quantity, quantity),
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
  const plan: BlueprintPlan = {
    build: [],
    contract: [],
    keep: [],
    rest: [],
    toBuy: [],
    materialsCost: 0,
  };
  const needed = new Map<number, { name: string; quantity: number; each: number }>();
  const others: AppraisalItem[] = [];

  for (const item of items) {
    if (!item.contractOnly) {
      others.push(item);
      continue;
    }
    const contract = item.contractEach === undefined ? null : item.contractEach * item.quantity;
    const build = lookup(item.typeId);
    const built = build && buildNetOf(build, item.quantity, fees, pricePercent);
    if (clearOut || build === null || built === null || built <= (contract ?? 0)) {
      if (contract === null) others.push(item);
      else {
        const gain = built === null ? null : built - contract;
        plan.contract.push({ item, net: contract, gain });
      }
      continue;
    }
    const sells = {
      typeId: build.product.typeId,
      quantity: build.product.quantity * item.quantity,
    };
    const gain = contract === null ? null : built - contract;
    plan.build.push({ item, net: built, gain, sells });
    for (const { typeId, name, quantity, sell } of build.materials) {
      const total = (needed.get(typeId)?.quantity ?? 0) + quantity * item.quantity;
      needed.set(typeId, { name, quantity: total, each: sell ?? 0 });
      plan.materialsCost += (sell ?? 0) * quantity * item.quantity;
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
