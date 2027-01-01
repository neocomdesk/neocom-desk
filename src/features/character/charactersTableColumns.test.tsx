import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from '@/i18n';
import { useNeedsLogin } from '@/stores/authFailure';
import type { AchievementLookup } from '@/features/character/useCharacterAchievements';
import { buildColumns, type CharacterRow } from './charactersTableColumns';

vi.mock('@/app/loginFlow', () => ({ beginEveLogin: vi.fn(async () => {}) }));

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, options);

function columnsAt(now: number) {
  return buildColumns(
    t,
    0,
    new Map(),
    () => {},
    () => {},
    undefined,
    [],
    () => {},
    {} as AchievementLookup,
    now
  );
}

function nameCell(characterId: number, name: string) {
  const columns = columnsAt(0);
  const row = { character: { characterId, name, ownerHash: 'oh', addedAt: 0 } } as CharacterRow;
  return columns.name.render(row);
}

beforeEach(() => {
  useNeedsLogin.setState({ value: [2], hydrated: true });
});

describe('Characters table name cell', () => {
  it('shows Log in again on the row of a character whose login is dead', () => {
    render(<>{nameCell(2, 'Ada Vance')}</>);
    expect(screen.getByRole('button', { name: 'Log in again as Ada Vance' })).toBeInTheDocument();
  });

  it('shows nothing extra on a character whose login works', () => {
    render(<>{nameCell(3, 'Bo Rask')}</>);
    expect(screen.queryByRole('button', { name: /log in again/i })).not.toBeInTheDocument();
  });
});

describe('Characters table training cell', () => {
  it('counts down from the time the columns were built for', () => {
    const row = {
      queue: { state: 'training', trainingFinishMs: 3 * 3_600_000 },
    } as unknown as CharacterRow;
    const text = (now: number) => {
      const view = render(<>{columnsAt(now).training.render(row)}</>);
      const content = view.container.textContent;
      view.unmount();
      return content;
    };
    expect(text(0)).not.toBe(text(3_600_000));
  });
});
