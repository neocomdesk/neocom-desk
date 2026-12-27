import {
  VETTING_WATCH_ADD_MAX,
  type VettingSettings,
  type VettingWatchEntry,
} from '@/engine/vetting';
import { resolveCurrentAffiliations } from '@/features/character/affiliations';
import { readOrgContacts } from '@/features/character/contacts';
import { resolveNames } from '@/features/character/names';
import { unknownCharacterName } from '@/features/corp/playerRows';
import { chunk } from '@/lib/chunk';
import type { VettingSettingsPatch } from './vettingBackend';

export interface RedContact extends VettingWatchEntry {
  standing: number;
}

export async function loadRedContacts(characterId: number): Promise<RedContact[]> {
  const own = (await resolveCurrentAffiliations([characterId])).get(characterId);
  if (own === undefined) throw new Error('affiliation unavailable');
  const lists = await Promise.all([
    readOrgContacts(characterId, 'corporation', own.corporation_id),
    own.alliance_id === undefined ? [] : readOrgContacts(characterId, 'alliance', own.alliance_id),
  ]);
  const red = new Map<number, Omit<RedContact, 'name'>>();
  for (const list of lists) {
    if (list === null) throw new Error('contacts unavailable');
    for (const { contact_id: id, contact_type: category, standing } of list) {
      if (category === 'faction' || standing >= 0) continue;
      if (standing < (red.get(id)?.standing ?? 0)) red.set(id, { id, category, standing });
    }
  }
  const names = await resolveNames([...red.keys()]);
  return [...red.values()]
    .map((entry) => ({ ...entry, name: names.get(entry.id) ?? unknownCharacterName(entry.id) }))
    .sort((a, b) => a.standing - b.standing || a.name.localeCompare(b.name));
}

export interface WatchContactsAdded {
  added: number;
  notFit: number;
  refused: number;
}

export async function addWatchContacts(
  ids: readonly number[],
  room: number,
  save: (patch: VettingSettingsPatch) => Promise<VettingSettings>
): Promise<WatchContactsAdded> {
  const fit = ids.slice(0, room);
  const held = new Set<number>();
  for (const addWatchIds of chunk(fit, VETTING_WATCH_ADD_MAX)) {
    for (const { id } of (await save({ addWatchIds })).watchlist) held.add(id);
  }
  const added = fit.filter((id) => held.has(id)).length;
  return { added, notFit: ids.length - fit.length, refused: fit.length - added };
}
