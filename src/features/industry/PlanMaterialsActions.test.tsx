import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import type { UseTableExport } from '@/components/ui/useTableExport';
import { PlanMaterialsActions } from './PlanMaterialsActions';
import type { MaterialTableRow } from './subBuildPlan';

const narrow = vi.hoisted(() => ({ value: false }));
vi.mock('@/lib/useIsBelowDesktop', () => ({ useIsBelowDesktop: () => narrow.value }));

const materialsExport = {
  surface: 'build-plan-materials',
  columns: [],
  getRows: () => [],
  tableProps: {},
} as unknown as UseTableExport<MaterialTableRow>;

function renderActions(
  onGetMinerals?: () => void,
  compressedGas?: { checked: boolean; onChange: () => void }
) {
  render(
    <PlanMaterialsActions
      fetchedAt={null}
      copyState={null}
      copyDisabled={false}
      onCopy={() => {}}
      showExport
      materialsExport={materialsExport}
      onGetMinerals={onGetMinerals}
      compressedGas={compressedGas}
      onRefresh={() => {}}
    />
  );
}

describe('PlanMaterialsActions: Get from ore or ice', () => {
  afterEach(() => {
    narrow.value = false;
  });

  it('is a button in the header at desktop width', async () => {
    const onGetMinerals = vi.fn();
    renderActions(onGetMinerals);
    await userEvent.click(screen.getByRole('button', { name: 'Get from ore or ice' }));
    expect(onGetMinerals).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Export Materials' })).toBeInTheDocument();
  });

  it('sits in the more actions menu, above the export, below desktop width', async () => {
    narrow.value = true;
    const onGetMinerals = vi.fn();
    renderActions(onGetMinerals);
    expect(screen.queryByRole('button', { name: 'Get from ore or ice' })).toBeNull();
    const more = screen.getByRole('button', { name: 'Materials actions' });
    expect(screen.getAllByRole('button').at(-1)).toBe(more);
    await userEvent.click(more);
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Get from ore or ice');
    expect(items[1]).toHaveTextContent('Export table');
    await userEvent.click(items[0]!);
    expect(onGetMinerals).toHaveBeenCalledOnce();
  });

  it('sits in the menu at desktop width too when the gas checkbox takes its room', () => {
    renderActions(() => {}, { checked: false, onChange: () => {} });
    expect(screen.queryByRole('button', { name: 'Get from ore or ice' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Materials actions' })).toBeInTheDocument();
  });

  it('is absent when nothing can come from ore or ice', () => {
    narrow.value = true;
    renderActions();
    expect(screen.queryByRole('button', { name: 'Materials actions' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Export Materials' })).toBeInTheDocument();
  });
});
