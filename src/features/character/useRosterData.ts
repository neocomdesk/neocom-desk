import { liveQuery } from 'dexie';
import { useEffect, useState } from 'react';
import { loadRosterSnapshot, type RosterEntry } from '@/features/character/roster';
import { rosterCoreMap, mergeRosterCore, type RosterCore } from '@/features/character/rosterView';
import { keepUnchanged } from '@/lib/keepUnchanged';
import { loadRosterAttention, type AttentionEntry } from '@/features/character/rosterAttention';

const byId = (entries: readonly AttentionEntry[]) =>
  new Map(entries.map((entry) => [entry.characterId, entry]));

export function useRosterData() {
  const [rosterCore, setRosterCore] = useState<Map<number, RosterCore>>(new Map());
  const [attentionById, setAttentionById] = useState<Map<number, AttentionEntry>>(new Map());
  const [refreshingAll, setRefreshingAll] = useState(false);

  function applyRoster(roster: readonly RosterEntry[], now: number) {
    setRosterCore(rosterCoreMap(roster, now));
  }

  function mergeRosterEntry(entry: RosterEntry, now: number) {
    setRosterCore((previous) => mergeRosterCore(previous, entry, now));
  }

  useEffect(() => {
    const roster = liveQuery(() => loadRosterSnapshot()).subscribe({
      next: (entries) =>
        setRosterCore((previous) => keepUnchanged(previous, rosterCoreMap(entries, Date.now()))),
      error: () => undefined,
    });
    const attention = liveQuery(() => loadRosterAttention()).subscribe({
      next: (entries) => setAttentionById((previous) => keepUnchanged(previous, byId(entries))),
      error: () => undefined,
    });
    return () => {
      roster.unsubscribe();
      attention.unsubscribe();
    };
  }, []);

  async function refreshAll() {
    if (refreshingAll) return;
    setRefreshingAll(true);
    try {
      const now = Date.now();
      const [roster, attention] = await Promise.all([
        loadRosterSnapshot({ live: true, now, onEntry: (entry) => mergeRosterEntry(entry, now) }),
        loadRosterAttention({ live: true }),
      ]);
      applyRoster(roster, now);
      setAttentionById(byId(attention));
    } finally {
      setRefreshingAll(false);
    }
  }

  return { rosterCore, attentionById, refreshingAll, refreshAll };
}
