import type { MergedRow } from './queueRows';

export type EntryMergedRow = Extract<MergedRow, { kind: 'entry' }>;
export type PrereqMergedRow = Extract<MergedRow, { kind: 'prereq' }>;

export type DisplayRow =
  | MergedRow
  | { kind: 'entryRun'; id: string; rows: EntryMergedRow[] }
  | { kind: 'prereqRun'; id: string; rows: PrereqMergedRow[] };

export function skillLevelOf(row: EntryMergedRow | PrereqMergedRow): {
  skillTypeID: number;
  level: number;
} {
  return row.kind === 'entry'
    ? { skillTypeID: row.entry.skillTypeID, level: row.entry.targetLevel }
    : { skillTypeID: row.step.skillTypeID, level: row.step.level };
}

function sameRun(a: MergedRow, b: MergedRow): boolean {
  if (a.kind === 'marker' || b.kind === 'marker' || a.kind !== b.kind) return false;
  return skillLevelOf(a).skillTypeID === skillLevelOf(b).skillTypeID;
}

export function groupRows(
  rows: readonly MergedRow[],
  startsBand: (id: string) => boolean
): DisplayRow[] {
  const runs: MergedRow[][] = [];
  for (const row of rows) {
    const run = runs[runs.length - 1];
    if (run && sameRun(run[0], row) && !startsBand(row.id)) run.push(row);
    else runs.push([row]);
  }
  return runs.map((run): DisplayRow => {
    const [first] = run;
    if (run.length === 1) return first;
    const id = `run-${first.id}`;
    return first.kind === 'entry'
      ? { kind: 'entryRun', id, rows: run as EntryMergedRow[] }
      : { kind: 'prereqRun', id, rows: run as PrereqMergedRow[] };
  });
}
