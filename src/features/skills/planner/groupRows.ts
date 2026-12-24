import type { MergedRow } from './queueRows';

export type EntryMergedRow = Extract<MergedRow, { kind: 'entry' }>;
export type PrereqMergedRow = Extract<MergedRow, { kind: 'prereq' }>;

export type DisplayRow =
  | Extract<MergedRow, { kind: 'marker' }>
  | { kind: 'entry'; id: string; members: EntryMergedRow[]; child: boolean }
  | { kind: 'prereq'; id: string; members: PrereqMergedRow[]; child: boolean };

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
    if (first.kind === 'marker') return first;
    return first.kind === 'entry'
      ? { kind: 'entry', id: first.id, members: run as EntryMergedRow[], child: false }
      : { kind: 'prereq', id: first.id, members: run as PrereqMergedRow[], child: false };
  });
}

export function openRows(rows: readonly DisplayRow[], openIds: ReadonlySet<string>): DisplayRow[] {
  return rows.flatMap((row): DisplayRow[] => {
    if (row.kind === 'marker' || row.members.length === 1) return [row];
    if (!row.members.some((m) => openIds.has(m.id))) return [row];
    const children =
      row.kind === 'entry'
        ? row.members.map((m) => ({
            kind: 'entry' as const,
            id: `child:${m.id}`,
            members: [m],
            child: true,
          }))
        : row.members.map((m) => ({
            kind: 'prereq' as const,
            id: `child:${m.id}`,
            members: [m],
            child: true,
          }));
    return [row, ...children];
  });
}

export function dragMove(
  rows: readonly DisplayRow[],
  activeId: string,
  overId: string
): { activeId: string; overId: string; span: number } | null {
  const from = rows.findIndex((r) => r.id === activeId);
  const to = rows.findIndex((r) => r.id === overId);
  if (from === -1 || to === -1 || from === to) return null;
  const moved = rows[from];
  const target = rows[to];
  const over =
    target.kind === 'marker'
      ? target.id
      : target.members[to > from ? target.members.length - 1 : 0].id;
  if (moved.kind === 'marker') return { activeId: moved.id, overId: over, span: 1 };
  if (moved.kind === 'prereq') {
    return { activeId: moved.members[moved.members.length - 1].id, overId: over, span: 1 };
  }
  return { activeId: moved.members[0].id, overId: over, span: moved.members.length };
}
