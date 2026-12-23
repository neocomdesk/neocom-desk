export type UnitsByType = ReadonlyMap<number, number>;

export interface SupplyTransfer {
  from: number;
  to: number;
  typeId: number;
  unitsPerHour: number;
}

export interface CommittedSupply {
  left: Map<number, Map<number, number>>;
  transfers: SupplyTransfer[];
}

const EPSILON = 1e-9;

export function committedSupply(input: {
  exportablePerHour: ReadonlyMap<number, UnitsByType>;
  drawPerHour: ReadonlyMap<number, UnitsByType>;
  systemOf: ReadonlyMap<number, number>;
}): CommittedSupply {
  const { systemOf } = input;
  const left = new Map(
    [...input.exportablePerHour].map(([planetId, units]) => [planetId, new Map(units)])
  );
  const transfers: SupplyTransfer[] = [];
  const consumers = [...input.drawPerHour].sort(([a], [b]) => a - b);
  for (const [to, draw] of consumers) {
    const near = (planetId: number) => Number(systemOf.get(planetId) === systemOf.get(to));
    for (const [typeId, wanted] of draw) {
      const makers = [...left]
        .filter(([planetId, own]) => planetId !== to && (own.get(typeId) ?? 0) > EPSILON)
        .sort(
          ([a, aOwn], [b, bOwn]) =>
            near(b) - near(a) || (bOwn.get(typeId) ?? 0) - (aOwn.get(typeId) ?? 0) || a - b
        );
      let short = wanted;
      for (const [from, own] of makers) {
        if (short <= EPSILON) break;
        const available = own.get(typeId) ?? 0;
        const unitsPerHour = Math.min(short, available);
        transfers.push({ from, to, typeId, unitsPerHour });
        short -= unitsPerHour;
        if (available - unitsPerHour > EPSILON) own.set(typeId, available - unitsPerHour);
        else own.delete(typeId);
      }
    }
  }
  return { left, transfers };
}
