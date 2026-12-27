import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrgContact } from '@/esi/endpoints';
import type { VettingSettings } from '@/engine/vetting';
import { VETTING_DEFAULT_SETTINGS } from '@/engine/vetting';
import { resolveCurrentAffiliations } from '@/features/character/affiliations';
import { readOrgContacts } from '@/features/character/contacts';
import { resolveNames } from '@/features/character/names';
import { addWatchContacts, loadRedContacts } from './watchContacts';

vi.mock('@/features/character/affiliations', () => ({ resolveCurrentAffiliations: vi.fn() }));
vi.mock('@/features/character/contacts', () => ({ readOrgContacts: vi.fn() }));
vi.mock('@/features/character/names', () => ({ resolveNames: vi.fn() }));

const ME = 91;
const contact = (
  contact_id: number,
  contact_type: OrgContact['contact_type'],
  standing: number
): OrgContact => ({ contact_id, contact_type, standing });

function given(corporation: OrgContact[] | null, alliance: OrgContact[] | null = []) {
  vi.mocked(readOrgContacts).mockImplementation(async (_id, kind) =>
    kind === 'corporation' ? corporation : alliance
  );
}

beforeEach(() => {
  vi.mocked(resolveCurrentAffiliations).mockResolvedValue(
    new Map([[ME, { character_id: ME, corporation_id: 98000001, alliance_id: 99000001 }]])
  );
  vi.mocked(resolveNames).mockImplementation(
    async (ids) => new Map(ids.filter((id) => id !== 404).map((id) => [id, `Name ${id}`]))
  );
});

describe('loadRedContacts', () => {
  it('lists negative corporation and alliance contacts once, worst standing first', async () => {
    given(
      [contact(1, 'character', -5), contact(2, 'corporation', 5), contact(3, 'alliance', 0)],
      [contact(1, 'character', -10), contact(4, 'corporation', -7), contact(5, 'faction', -10)]
    );
    expect(await loadRedContacts(ME)).toEqual([
      { id: 1, name: 'Name 1', category: 'character', standing: -10 },
      { id: 4, name: 'Name 4', category: 'corporation', standing: -7 },
    ]);
  });

  it('shows the id of a contact EVE does not name', async () => {
    given([contact(404, 'character', -5)]);
    expect((await loadRedContacts(ME))[0].name).toBe('#404');
  });

  it('reads only the corporation for a pilot with no alliance', async () => {
    vi.mocked(resolveCurrentAffiliations).mockResolvedValue(
      new Map([[ME, { character_id: ME, corporation_id: 98000001 }]])
    );
    given([contact(1, 'character', -5)], [contact(2, 'character', -5)]);
    expect((await loadRedContacts(ME)).map((entry) => entry.id)).toEqual([1]);
  });

  it('fails rather than read as an empty list when a read or the affiliation fails', async () => {
    given([], null);
    await expect(loadRedContacts(ME)).rejects.toThrow();
    given([]);
    vi.mocked(resolveCurrentAffiliations).mockResolvedValue(new Map());
    await expect(loadRedContacts(ME)).rejects.toThrow();
  });
});

describe('addWatchContacts', () => {
  const ids = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
  const server = (refuse: readonly number[] = []) => {
    const settings: VettingSettings = { ...VETTING_DEFAULT_SETTINGS, watchlist: [] };
    return vi.fn(async ({ addWatchIds = [] }: { addWatchIds?: number[] }) => {
      settings.watchlist = [
        ...settings.watchlist,
        ...addWatchIds
          .filter((id) => !refuse.includes(id))
          .map((id) => ({ id, name: `N${id}`, category: 'character' as const })),
      ];
      return settings;
    });
  };

  it('sends batches of 50 up to the room left, and counts what did not fit', async () => {
    const save = server();
    expect(await addWatchContacts(ids(130), 120, save)).toEqual({
      added: 120,
      notFit: 10,
      refused: 0,
    });
    expect(save.mock.calls.map(([patch]) => patch.addWatchIds?.length)).toEqual([50, 50, 20]);
  });

  it('counts the ones the server did not take', async () => {
    expect(await addWatchContacts(ids(3), 200, server([2]))).toEqual({
      added: 2,
      notFit: 0,
      refused: 1,
    });
  });
});
