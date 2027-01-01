import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { db } from '@/db';
import { useCourierCollateralRatio } from '@/features/contractSearch/collateralThreshold';
import { useItemFlagMultiple } from '@/features/contractSearch/contractFlagThreshold';
import { ContractFlagSettingsForm } from './ContractFlagSettingsForm';

beforeEach(async () => {
  await db.settings.clear();
  useCourierCollateralRatio.setState({ hydrated: false });
  useItemFlagMultiple.setState({ hydrated: false });
});

describe('ContractFlagSettingsForm', () => {
  it('writes the item flag multiple to the shared store', async () => {
    const user = userEvent.setup();
    render(<ContractFlagSettingsForm />);
    const items = await screen.findByRole('group', { name: 'Flag item contracts at' });
    await user.click(within(items).getByRole('button', { name: '50×' }));
    expect(useItemFlagMultiple.getState().value).toBe(50);
  });

  it('writes the courier collateral ratio to the shared store', async () => {
    const user = userEvent.setup();
    render(<ContractFlagSettingsForm />);
    const courier = await screen.findByRole('group', { name: 'Flag courier collateral at' });
    const options = within(courier).getAllByRole('button');
    const other = options.find((b) => b.getAttribute('aria-pressed') === 'false')!;
    await user.click(other);
    expect(useCourierCollateralRatio.getState().value).toBe(
      Number(other.textContent!.replace(/×.*/, ''))
    );
  });
});
