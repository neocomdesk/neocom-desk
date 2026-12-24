import { describe, it, expect } from 'vitest';
import type { MergedRow } from './queueRows';
import { dragMove, groupRows, openRows } from './groupRows';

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
    r.kind === 'marker' || r.members.length === 1 ? r.id : r.members.map((m) => m.id)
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

describe('openRows', () => {
  const grouped = groupRows([entry(1, 1), entry(1, 2)], () => false);

  it('lists a run’s levels under it, keeping the run’s own id', () => {
    expect(openRows(grouped, new Set(['1-2'])).map((r) => r.id)).toEqual([
      '1-1',
      'child:1-1',
      'child:1-2',
    ]);
    expect(openRows(grouped, new Set()).map((r) => r.id)).toEqual(['1-1']);
  });
});

describe('dragMove', () => {
  const rows = groupRows([entry(2, 1), entry(1, 1), entry(1, 2), entry(3, 1)], () => false);

  it('moves a whole run, and lands past the far end of the run it is dropped on', () => {
    expect(dragMove(rows, '1-1', '2-1')).toEqual({ activeId: '1-1', overId: '2-1', span: 2 });
    expect(dragMove(rows, '2-1', '1-1')).toEqual({ activeId: '2-1', overId: '1-2', span: 1 });
    expect(dragMove(rows, '3-1', '1-1')).toEqual({ activeId: '3-1', overId: '1-1', span: 1 });
  });

  it('ignores a drop on itself', () => {
    expect(dragMove(rows, '1-1', '1-1')).toBeNull();
  });
});
