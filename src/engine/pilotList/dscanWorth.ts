export interface HullCount {
  typeId: number;
  count: number;
}

export interface WorthLine {
  typeId: number;
  count: number;
  unit: number | null;
  total: number | null;
}

export interface Worth {
  lines: WorthLine[];
  total: number;
  unpriced: number;
}

export function buildWorth(
  hulls: readonly HullCount[],
  prices: ReadonlyMap<number, number | null>
): Worth {
  let total = 0;
  let unpriced = 0;
  const lines = hulls.map(({ typeId, count }): WorthLine => {
    const unit = prices.get(typeId) ?? null;
    if (unit === null) {
      unpriced += count;
      return { typeId, count, unit: null, total: null };
    }
    total += unit * count;
    return { typeId, count, unit, total: unit * count };
  });
  lines.sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
  return { lines, total, unpriced };
}

export interface HullDelta {
  typeId: number;
  delta: number;
}
