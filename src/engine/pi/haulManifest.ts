import type { ImportedInput } from './importedInputs';

export interface HaulLine {
  typeId: number;
  name: string;
  units: number;
  m3: number | null;
}

export interface HaulManifest {
  colonies: { key: string; lines: HaulLine[] }[];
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
  const perColony = colonies.map(({ key, inputs }) => ({
    key,
    lines: inputs.map((input) => {
      const units = Math.ceil(input.unitsPerDay * days - FLOAT_NOISE);
      const m3 = input.m3PerDay === null ? null : units * (input.m3PerDay / input.unitsPerDay);
      const total = totals.get(input.typeId);
      if (total) {
        total.units += units;
        total.m3 = total.m3 === null || m3 === null ? null : total.m3 + m3;
      } else totals.set(input.typeId, { typeId: input.typeId, name: input.name, units, m3 });
      return { typeId: input.typeId, name: input.name, units, m3 };
    }),
  }));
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
