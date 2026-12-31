import {
  listNetOf,
  refineFromDetail,
  type AppraisalItem,
  type AppraisalNetFees,
  type AppraisalRefine,
} from './appraisal';
import { effectiveMaterials } from '@/engine/industry/materials';
import type { FacilityContext, IndustryBlueprint } from '@/engine/industry/types';
import { sum } from '@/engine/math';

export interface BlueprintCopy {
  runs: number;
  me: number;
}

export interface HeldCopies {
  copies: number;
  runs: number;
  me: number | null;
}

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
  copy?: HeldCopies;
}

export type BlueprintLookup = (typeId: number, copies: number) => BlueprintBuild | null;

export function pastedCopyRuns<T extends BlueprintCopy>(
  held: readonly T[],
  quantity: number
): { used: T[]; spare: number; runs: number } {
  const used = [...held].sort((a, b) => a.me - b.me || a.runs - b.runs).slice(0, quantity);
  const spare = quantity - used.length;
  return { used, spare, runs: sum(used.map((copy) => copy.runs)) + spare };
}

export function stackBuild(
  blueprint: IndustryBlueprint,
  held: readonly BlueprintCopy[],
  quantity: number,
  ctx: FacilityContext
): { runs: number; materials: { typeID: number; quantity: number }[]; copy?: HeldCopies } {
  const { used, spare, runs: totalRuns } = pastedCopyRuns(held, quantity);
  const jobs = used.map((copy) => ({ ...copy, times: 1 }));
  if (spare > 0) jobs.push({ runs: 1, me: 0, times: spare });
  const materials = new Map<number, number>();
  for (const { runs, me, times } of jobs) {
    for (const material of effectiveMaterials(blueprint, runs, me, ctx)) {
      const before = materials.get(material.typeID) ?? 0;
      materials.set(material.typeID, before + material.quantity * times);
    }
  }
  return {
    runs: totalRuns,
    materials: [...materials].map(([typeID, total]) => ({ typeID, quantity: total })),
    copy:
      used.length === 0
        ? undefined
        : {
            copies: used.length,
            runs: sum(used.map((job) => job.runs)),
            me: used.every((job) => job.me === used[0]!.me) ? used[0]!.me : null,
          },
  };
}

export interface BlueprintLine {
  item: AppraisalItem;
  net: number;
  gain: number | null;
  sells?: { typeId: number; quantity: number };
  copy?: HeldCopies;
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
  fees: AppraisalNetFees,
  pricePercent: number
): number | null {
  const sell =
    product.sell === null || product.recentSale === null
      ? product.sell
      : Math.min(product.sell, product.recentSale);
  const revenue = listNetOf({ ...product, sell }, fees, pricePercent);
  if (revenue === null || jobFee === null) return null;
  let cost = jobFee;
  for (const material of materials) {
    if (material.sell === null) return null;
    cost += material.sell * material.quantity;
  }
  return revenue - cost;
}

function contractOf(item: AppraisalItem, copy: HeldCopies | undefined): number | null {
  if (item.contractEach === undefined) return null;
  const cheapest = item.contractEach * item.quantity;
  if (copy === undefined || item.contractPerRun === undefined) return cheapest;
  const byRuns =
    item.contractPerRun * copy.runs + item.contractEach * (item.quantity - copy.copies);
  return Math.max(cheapest, byRuns);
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
    const build = lookup(item.typeId, item.quantity);
    const contract = contractOf(item, build?.copy);
    const built = build && buildNetOf(build, fees, pricePercent);
    if (clearOut || build === null || built === null || built <= (contract ?? 0)) {
      if (contract === null) others.push(item);
      else {
        const gain = built === null ? null : built - contract;
        plan.contract.push({ item, net: contract, gain, copy: build?.copy });
      }
      continue;
    }
    const sells = { typeId: build.product.typeId, quantity: build.product.quantity };
    const gain = contract === null ? null : built - contract;
    plan.build.push({ item, net: built, gain, sells, copy: build.copy });
    for (const { typeId, name, quantity, sell } of build.materials) {
      const total = (needed.get(typeId)?.quantity ?? 0) + quantity;
      needed.set(typeId, { name, quantity: total, each: sell ?? 0 });
      plan.materialsCost += (sell ?? 0) * quantity;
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
