import type { DeadlineSeverity } from '@/engine/character/severity';
import type { NotificationFeedRecord } from '@/db';
import type { AlertTypeGroup } from './alertGroups';

export const ALERT_SECTIONS = ['danger', 'needsYou', 'info'] as const;
export type AlertSectionId = (typeof ALERT_SECTIONS)[number];

const SECTION_OF: Record<DeadlineSeverity, AlertSectionId> = {
  critical: 'danger',
  warning: 'needsYou',
  watch: 'info',
  clear: 'info',
};

export interface AlertSection {
  id: AlertSectionId;
  groups: AlertTypeGroup[];
}

export function sectionGroups(groups: readonly AlertTypeGroup[]): AlertSection[] {
  return ALERT_SECTIONS.map((id) => ({
    id,
    groups: groups
      .filter((group) => SECTION_OF[group.severity] === id)
      .sort((a, b) => b.newestFiredAt - a.newestFiredAt),
  })).filter((section) => section.groups.length > 0);
}

export interface CharacterFires {
  characterId: number;
  count: number;
  entries: NotificationFeedRecord[];
}

export function firesByCharacter(entries: readonly NotificationFeedRecord[]): CharacterFires[] {
  const byId = new Map<number, NotificationFeedRecord[]>();
  for (const entry of entries) {
    const list = byId.get(entry.characterId);
    if (list) list.push(entry);
    else byId.set(entry.characterId, [entry]);
  }
  return [...byId].map(([characterId, own]) => ({ characterId, count: own.length, entries: own }));
}

export interface DoneDay {
  day: 'today' | 'yesterday' | 'earlier';
  at: number;
  entries: NotificationFeedRecord[];
}

export function doneByDay(entries: readonly NotificationFeedRecord[], now: number): DoneDay[] {
  const before = new Date(now);
  before.setDate(before.getDate() - 1);
  const today = new Date(now).toDateString();
  const yesterday = before.toDateString();
  const days = new Map<string, DoneDay>();
  for (const entry of entries) {
    const at = entry.dismissedAt ?? entry.firedAt;
    const key = new Date(at).toDateString();
    const existing = days.get(key);
    if (existing) {
      existing.entries.push(entry);
      continue;
    }
    const day = key === today ? 'today' : key === yesterday ? 'yesterday' : 'earlier';
    days.set(key, { day, at, entries: [entry] });
  }
  return [...days.values()];
}
