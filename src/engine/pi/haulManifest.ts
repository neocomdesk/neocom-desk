import type { ImportedInput } from './importedInputs';

export interface HaulLine {
  typeId: number;
  name: string;
  units: number;
  m3: number | null;
}

export interface HaulManifest {
  colonies: ReadonlyMap<string, HaulLine[]>;
  lines: HaulLine[];
  units: number;
  m3: number;
  volumeIncomplete: boolean;
}

const FLOAT_NOISE = 1e-6;

export function haulManifest(
  colonies: readonly { key: string; inputs: readonly ImportedInput[] }[],
  days: number
): HaulManifest {
  const totals = new Map<number, HaulLine>();
  const perColony = new Map<string, HaulLine[]>();
  for (const { key, inputs } of colonies) {
    perColony.set(
      key,
      inputs.map((input) => {
        const units = Math.ceil(input.unitsPerDay * days - FLOAT_NOISE);
        const m3 = input.m3PerDay === null ? null : units * (input.m3PerDay / input.unitsPerDay);
        const line = { typeId: input.typeId, name: input.name, units, m3 };
        const total = totals.get(input.typeId);
        if (!total) totals.set(input.typeId, { ...line });
        else {
          total.units += units;
          total.m3 = total.m3 === null || m3 === null ? null : total.m3 + m3;
        }
        return line;
      })
    );
  }
  const lines = [...totals.values()].sort(
    (a, b) => (b.m3 ?? 0) - (a.m3 ?? 0) || a.typeId - b.typeId
  );
  return {
    colonies: perColony,
    lines,
    units: lines.reduce((sum, line) => sum + line.units, 0),
    m3: lines.reduce((sum, line) => sum + (line.m3 ?? 0), 0),
    volumeIncomplete: lines.some((line) => line.m3 === null),
  };
}
