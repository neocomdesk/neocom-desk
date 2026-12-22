import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { AddDoctrineDialog } from './AddDoctrineDialog';

vi.mock('./doctrineSources', () => ({
  snapshotFromEft: async () => ({
    ok: false,
    unresolved: [{ line: 2, text: 'Nope', reason: 'unknown item', kind: 'unknown-item' }],
  }),
  doctrineFromFitting: vi.fn(),
  doctrineShareCode: vi.fn(),
}));
vi.mock('@/features/fittings/useSavedFittingRecords', () => ({
  useSavedFittingRecords: () => [],
}));
vi.mock('./useDoctrineTypeNames', () => ({ useDoctrineTypeNames: () => () => '' }));

describe('AddDoctrineDialog', () => {
  it('marks the number beside a line it could not read', async () => {
    render(<AddDoctrineDialog source="eft" characterId={1} onAdd={vi.fn()} onClose={vi.fn()} />);
    await userEvent.type(screen.getByRole('textbox'), 'first{Enter}Nope');
    await waitFor(() =>
      expect(
        [...document.querySelectorAll('li[data-error]')].map((line) => line.textContent)
      ).toEqual(['2'])
    );
  });
});
