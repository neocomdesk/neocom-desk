import { describe, it, expect } from 'vitest';
import type { MergedRow } from './queueRows';
import { groupRows } from './groupRows';

const entry = (skillTypeID: number, targetLevel: number): MergedRow => ({
  kind: 'entry',
  id: `${skillTypeID}-${targetLevel}`,
  entry: { skillTypeID, targetLevel },
  seconds: 0,
  cumulativeSeconds: 0,
  steps: [],
  stepIndices: [],
});

const marker: MergedRow = { kind: 'marker', id: 'marker-0', markerIndex: 0 };

const shape = (rows: readonly MergedRow[], bands: string[] = []) =>
  groupRows(rows, (id) => bands.includes(id)).map((r) =>
    r.kind === 'entryRun' || r.kind === 'prereqRun' ? r.rows.map((m) => m.id) : r.id
  );

describe('groupRows', () => {
  it('joins neighbouring levels of one skill', () => {
    expect(shape([entry(1, 1), entry(1, 2), entry(2, 1)])).toEqual([['1-1', '1-2'], '2-1']);
  });

  it('keeps a skill apart when another skill trains between its levels', () => {
    expect(shape([entry(1, 1), entry(2, 1), entry(1, 2)])).toEqual(['1-1', '2-1', '1-2']);
  });

  it('breaks a run at a remap marker and at a band header', () => {
    expect(shape([entry(1, 1), marker, entry(1, 2)])).toEqual(['1-1', 'marker-0', '1-2']);
    expect(shape([entry(1, 1), entry(1, 2)], ['1-2'])).toEqual(['1-1', '1-2']);
  });
});
