import { describe, expect, it } from 'vitest';
import { haulManifest } from './haulManifest';
import type { ImportedInput } from './importedInputs';

const input = (typeId: number, unitsPerDay: number, m3Each: number | null): ImportedInput => ({
  typeId,
  name: `Type ${typeId}`,
  unitsPerDay,
  m3PerDay: m3Each === null ? null : unitsPerDay * m3Each,
  factories: 1,
});

describe('haulManifest', () => {
  it('multiplies by the window and combines colonies by type with per-colony subtotals', () => {
    const result = haulManifest(
      [
        { key: 'a', inputs: [input(1, 4800, 0.38)] },
        { key: 'b', inputs: [input(1, 960, 0.38)] },
      ],
      3
    );
    expect([...result.colonies].map(([key, lines]) => [key, lines[0]!.units])).toEqual([
      ['a', 14400],
      ['b', 2880],
    ]);
    expect(result.lines).toEqual([{ typeId: 1, name: 'Type 1', units: 17280, m3: 17280 * 0.38 }]);
    expect(result.units).toBe(17280);
    expect(result.volumeIncomplete).toBe(false);
  });

  it('rounds up to whole units per colony, without float noise', () => {
    const result = haulManifest(
      [
        { key: 'a', inputs: [input(1, 10.4, 1)] },
        { key: 'b', inputs: [input(1, 10.0000000001, 1)] },
      ],
      1
    );
    expect(result.lines[0]!.units).toBe(21);
  });

  it('marks the total incomplete when a volume is unknown', () => {
    const result = haulManifest([{ key: 'a', inputs: [input(1, 10, 2), input(2, 5, null)] }], 1);
    expect(result.volumeIncomplete).toBe(true);
    expect(result.m3).toBe(20);
    expect(result.lines.find((l) => l.typeId === 2)!.m3).toBeNull();
  });

  it('is empty for no colonies', () => {
    expect(haulManifest([], 3)).toMatchObject({ lines: [], units: 0, m3: 0 });
  });
});
