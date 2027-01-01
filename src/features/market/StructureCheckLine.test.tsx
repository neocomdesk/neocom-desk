import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useAddedStructures } from './addedStructures';
import { StructureCheckLine } from './StructureCheckLine';
import type { CheckedStructure, StructureCheck } from './useStructureOrders';

const SYSTEMS = new Map([[1, { name: 'Amamake', security: 0.4 }]]);

const structure = (
  id: number,
  result: CheckedStructure['result'],
  sellCount = 0
): CheckedStructure => ({ id, name: `Keep ${id}`, systemId: 1, added: false, result, sellCount });

const check = (extra: Partial<StructureCheck> = {}): StructureCheck => ({
  status: 'ready',
  checked: [],
  skipped: 0,
  found: null,
  rechecking: false,
  recheck: vi.fn(),
  isInScope: () => true,
  ...extra,
});

const show = (value: StructureCheck, characterId: number | null = 7) =>
  render(<StructureCheckLine check={value} characterId={characterId} solarSystems={SYSTEMS} />);

describe('StructureCheckLine', () => {
  it('shows nothing when structures do not apply or nobody is signed in', () => {
    const { container, unmount } = show(check({ status: 'off' }));
    expect(container).toBeEmptyDOMElement();
    unmount();
    expect(show(check(), null).container).toBeEmptyDOMElement();
  });

  it('says when the permission is missing', () => {
    show(check({ status: 'locked' }));
    expect(screen.getByRole('button', { name: /permission needed/ })).toBeVisible();
  });

  it('counts what was checked and states each gap', () => {
    show(
      check({
        checked: [structure(1, 'ok', 3), structure(2, 'refused'), structure(3, 'failed')],
        skipped: 4,
      })
    );
    expect(screen.getByRole('button', { name: '1 player structure checked' })).toBeVisible();
    expect(screen.getByText('· 1 with no access')).toBeVisible();
    expect(screen.getByText("· 1 didn't load")).toBeVisible();
    expect(screen.getByText('· 4 more not checked')).toBeVisible();
  });

  it('does not claim a check when nothing could be read', () => {
    show(check({ checked: [structure(1, 'refused')] }));
    expect(screen.getByRole('button', { name: 'No player structures read' })).toBeVisible();
  });

  it('lists each structure, failures first, and checks again on request', async () => {
    const recheck = vi.fn();
    show(
      check({
        checked: [structure(1, 'ok', 3), structure(2, 'refused'), structure(3, 'failed')],
        recheck,
      })
    );
    await userEvent.click(screen.getByRole('button', { name: '1 player structure checked' }));
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((row) => row.textContent)
    ).toEqual([
      "Keep 3Amamake 0.4Didn't load",
      'Keep 1Amamake 0.43 sell orders',
      'Keep 2Amamake 0.4No access',
    ]);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Check again' }));
    expect(recheck).toHaveBeenCalledOnce();
  });

  it('removes an added structure and moves focus to the next row', async () => {
    const place = (id: number) => ({ id, name: `Keep ${id}`, systemId: 1 });
    await useAddedStructures.getState().setValue([place(1), place(2)]);
    show(check({ checked: [{ ...structure(1, 'ok', 3), added: true }, structure(2, 'ok', 1)] }));
    await userEvent.click(screen.getByRole('button', { name: '2 player structures checked' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove Keep 1' }));
    await waitFor(() => expect(useAddedStructures.getState().value).toEqual([place(2)]));
    expect(screen.getAllByRole('listitem')[1]).toHaveFocus();
  });
});
