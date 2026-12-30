import { expect, it } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import { db } from '@/db';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { AppShell } from './AppShell';
import { SAMPLE_ACTIVE_CHARACTER } from './sampleData';

const shell = { path: '/', routes: () => [] };

const activeCharacterId = () => useActiveCharacter.getState().activeCharacterId;

function renderShell() {
  return render(<AppShell shell={shell}>{null}</AppShell>);
}

async function shellReady(container: HTMLElement) {
  await waitFor(() => expect(container.querySelector('[data-shell-ready]')).not.toBeNull());
}

it('leaves no active Character behind for the next story', async () => {
  const { unmount } = renderShell();
  await waitFor(() => expect(activeCharacterId()).toBe(SAMPLE_ACTIVE_CHARACTER.characterId));
  unmount();
  expect(activeCharacterId()).toBeNull();
});

it('leaves no stored account for the next story to hydrate from', async () => {
  const { container, unmount } = renderShell();
  await shellReady(container);
  unmount();
  await waitFor(async () => {
    expect(await db.settings.count()).toBe(0);
    expect(await db.characters.count()).toBe(0);
    expect(await db.tokens.count()).toBe(0);
  });
  await useActiveCharacter.getState().hydrate();
  expect(activeCharacterId()).toBeNull();
});

it('keeps the account of a shell that mounts right after another ends', async () => {
  const first = renderShell();
  await shellReady(first.container);
  first.unmount();
  const second = renderShell();
  await shellReady(second.container);
  await useActiveCharacter.getState().hydrate();
  expect(activeCharacterId()).toBe(SAMPLE_ACTIVE_CHARACTER.characterId);
});
