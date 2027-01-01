import { describe, expect, it, vi } from 'vitest';
import { loadOwnedBlueprintCopies } from './ownedBlueprintCopies';

const blueprint = (type_id: number, runs: number, material_efficiency: number) => ({
  type_id,
  runs,
  material_efficiency,
});

vi.mock('@/features/character/allCharactersFanOut', () => ({
  fanOutAllCharacters: async () => ({
    entries: [[blueprint(100, 10, 10), blueprint(100, -1, 10)], [blueprint(100, 3, 2)]],
    skipped: [],
  }),
}));
vi.mock('@/features/industry/data', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  loadCharacterBlueprints: vi.fn(),
}));

describe('loadOwnedBlueprintCopies', () => {
  it('groups every character’s copies by blueprint, leaving originals out', async () => {
    await expect(loadOwnedBlueprintCopies()).resolves.toEqual(
      new Map([
        [
          100,
          [
            { runs: 10, me: 10 },
            { runs: 3, me: 2 },
          ],
        ],
      ])
    );
  });
});
