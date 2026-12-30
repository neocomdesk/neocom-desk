import { useEffect, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { RowMoreActions } from '@/components/ui';
import { CharacterRowContextMenu } from './CharacterRowContextMenu';

function Opened({ onOpen }: { onOpen: (focused: Element | null) => void }) {
  useEffect(() => onOpen(document.activeElement), [onOpen]);
  return <p>Opened</p>;
}

function Host({ onOpen }: { onOpen: (focused: Element | null) => void }) {
  const [removing, setRemoving] = useState(false);
  return (
    <MemoryRouter>
      <CharacterRowContextMenu characterId={1} name="Pilot One" onRemove={() => setRemoving(true)}>
        <div>
          <RowMoreActions />
        </div>
      </CharacterRowContextMenu>
      {removing && <Opened onOpen={onOpen} />}
    </MemoryRouter>
  );
}

function withEachTimerInItsOwnTurn(run: () => void) {
  vi.useFakeTimers();
  const schedule = globalThis.setTimeout;
  let turn = 0;
  vi.stubGlobal('setTimeout', (callback: () => void) => schedule(callback, ++turn));
  try {
    run();
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
}

describe('CharacterRowContextMenu', () => {
  it('opens the removal only once focus is back on the menu button', () => {
    const focused: (Element | null)[] = [];
    const onOpen = (element: Element | null) => void focused.push(element);
    render(<Host onOpen={onOpen} />);
    const menuButton = screen.getByRole('button', { name: 'More actions for Pilot One' });

    withEachTimerInItsOwnTurn(() => {
      fireEvent.keyDown(menuButton, { key: 'Enter' });
      fireEvent.click(screen.getByRole('menuitem', { name: 'Remove Pilot One' }));
      while (vi.getTimerCount() > 0 && focused.length === 0) {
        act(() => void vi.advanceTimersToNextTimer());
      }
    });

    expect(focused).toEqual([menuButton]);
  });

  it('opens the removal from the right-click menu', async () => {
    render(<Host onOpen={() => {}} />);

    fireEvent.contextMenu(screen.getByRole('button', { name: 'More actions for Pilot One' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remove Pilot One' }));

    expect(await screen.findByText('Opened')).toBeInTheDocument();
  });
});
