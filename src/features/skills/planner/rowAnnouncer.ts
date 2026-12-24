import { romanLevel } from '@/engine/projection';
import type { Announcements } from '@dnd-kit/core';
import { skillLevelOf, type DisplayRow } from './groupRows';

export function formatLevelLabel(name: string, level: number): string {
  return `${name} ${romanLevel(level)}`;
}

export function levelRange(first: number, last: number): string {
  return first === last ? romanLevel(last) : `${romanLevel(first)}–${romanLevel(last)}`;
}

interface RowAnnouncer {
  describeRow: (id: string) => string;
  announcements: Announcements;
}

export function buildRowAnnouncer(
  rows: readonly DisplayRow[],
  nameFor: (skillTypeID: number) => string,
  t: (key: string, options?: Record<string, unknown>) => string
): RowAnnouncer {
  const rowById = new Map<string, DisplayRow>();
  const positions = new Map<string, number>();
  rows.forEach((r, i) => {
    rowById.set(r.id, r);
    positions.set(r.id, i + 1);
  });
  const total = rows.length;

  function describeRow(id: string): string {
    const row = rowById.get(id);
    if (!row) return id;
    if (row.kind === 'marker') return t('plans.markerRow');
    const members = row.kind === 'entryRun' || row.kind === 'prereqRun' ? row.rows : [row];
    const first = skillLevelOf(members[0]);
    const last = skillLevelOf(members[members.length - 1]);
    return `${nameFor(first.skillTypeID)} ${levelRange(first.level, last.level)}`;
  }

  function positionOf(id: string): number {
    return positions.get(id) ?? total;
  }

  return {
    describeRow,
    announcements: {
      onDragStart: ({ active }) =>
        t('plans.dragAnnounceStart', { name: describeRow(String(active.id)) }),
      onDragOver: ({ active, over }) =>
        over
          ? t('plans.dragAnnounceOver', {
              name: describeRow(String(active.id)),
              position: positionOf(String(over.id)),
              total,
            })
          : t('plans.dragAnnounceOverNone', { name: describeRow(String(active.id)) }),
      onDragEnd: ({ active, over }) =>
        over
          ? t('plans.dragAnnounceEnd', {
              name: describeRow(String(active.id)),
              position: positionOf(String(over.id)),
              total,
            })
          : t('plans.dragAnnounceCancelled', { name: describeRow(String(active.id)) }),
      onDragCancel: ({ active }) =>
        t('plans.dragAnnounceCancelled', { name: describeRow(String(active.id)) }),
    },
  };
}
