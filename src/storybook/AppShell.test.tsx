import { expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { AppShell } from './AppShell';
import { SAMPLE_ACTIVE_CHARACTER } from './sampleData';

const shell = { path: '/', routes: () => [] };

it('leaves no active Character behind for the next story', async () => {
  const { unmount } = render(<AppShell shell={shell}>{null}</AppShell>);
  await waitFor(() =>
    expect(useActiveCharacter.getState().activeCharacterId).toBe(
      SAMPLE_ACTIVE_CHARACTER.characterId
    )
  );
  unmount();
  expect(useActiveCharacter.getState().activeCharacterId).toBeNull();
});
