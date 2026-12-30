import { lowestBuyNowAsks, type BuyNowAsk } from '@/engine/contracts/buyNowAsk';
import type { AppraisalUnmatched } from '@/engine/market/appraisalMatch';
import type { AppraisalPasteEntry } from '@/engine/market/appraisalPaste';
import {
  loadOfferIndex,
  loadOffersForTypes,
} from '@/features/contractSearch/publicContractOfferIndex';
import { memoizeAsync } from '@/lib/memoizeAsync';
import { loadTypes } from '@/sde/loadSde';

export interface ContractOnlyLine {
  typeId: number;
  name: string;
  quantity: number;
}

export interface AppraisalContracts {
  contractOnly: ContractOnlyLine[];
  unpriced: AppraisalUnmatched[];
  unmatched: AppraisalUnmatched[];
  asks: ReadonlyMap<number, BuyNowAsk>;
}

const typesByLowerName = memoizeAsync(async () => {
  const types = await loadTypes();
  const byName = new Map<string, { typeId: number; name: string }>();
  for (const id in types) {
    const key = types[id].name.toLowerCase();
    if (!byName.has(key)) byName.set(key, { typeId: Number(id), name: types[id].name });
  }
  return byName;
});

export async function loadAppraisalContracts(
  matchedTypeIds: readonly number[],
  unmatched: readonly AppraisalUnmatched[],
  entries: readonly Pick<AppraisalPasteEntry, 'name' | 'quantity'>[]
): Promise<AppraisalContracts> {
  const quantities = new Map<string, number>();
  for (const { name, quantity } of entries) {
    const key = name.trim().toLowerCase();
    quantities.set(key, (quantities.get(key) ?? 0) + quantity);
  }
  const byName = unmatched.length === 0 ? null : await typesByLowerName().catch(() => null);
  const real: { line: AppraisalUnmatched; typeId: number; name: string; key: string }[] = [];
  const unknown: AppraisalUnmatched[] = [];
  for (const line of unmatched) {
    const key = line.name.trim().toLowerCase();
    const type = byName?.get(key);
    if (type) real.push({ line, key, ...type });
    else unknown.push(line);
  }
  const withoutContracts: AppraisalContracts = {
    contractOnly: [],
    unpriced: real.map(({ line }) => line),
    unmatched: unknown,
    asks: new Map(),
  };
  try {
    const index = await loadOfferIndex();
    if (!index) return withoutContracts;
    const contractOnly: ContractOnlyLine[] = [];
    const unpriced: AppraisalUnmatched[] = [];
    for (const { line, key, typeId, name } of real) {
      if (index.types.has(typeId)) {
        contractOnly.push({ typeId, name, quantity: quantities.get(key) ?? 1 });
      } else {
        unpriced.push(line);
      }
    }
    const wanted = new Set(
      [...matchedTypeIds, ...contractOnly.map((line) => line.typeId)].filter((typeId) =>
        index.types.has(typeId)
      )
    );
    const rows = wanted.size === 0 ? [] : ((await loadOffersForTypes(index, wanted)) ?? []);
    return { contractOnly, unpriced, unmatched: unknown, asks: lowestBuyNowAsks(rows) };
  } catch {
    return withoutContracts;
  }
}
