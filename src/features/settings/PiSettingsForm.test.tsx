import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { db } from '@/db';
import { resetHubStores } from '@/test/hubStores';
import { useCadence, DEFAULT_PI_CADENCE } from '@/features/pi/cadencePref';
import { DEFAULT_GOAL_PLANNER_PREFS, useGoalPlannerPrefs } from '@/features/pi/goalPlannerPrefs';
import { DEFAULT_PI_SETTINGS, usePiSettings } from '@/features/pi/piSettings';
import { PiSettingsForm } from './PiSettingsForm';

beforeEach(async () => {
  await db.settings.clear();
  resetHubStores();
  usePiSettings.setState({ value: DEFAULT_PI_SETTINGS, hydrated: false });
  useCadence.setState({ value: DEFAULT_PI_CADENCE, hydrated: false });
  useGoalPlannerPrefs.setState({ value: DEFAULT_GOAL_PLANNER_PREFS, hydrated: false });
});

describe('PiSettingsForm', () => {
  it('shows the sell market, buy tiers and cadence, with buying off by default', async () => {
    render(<PiSettingsForm />);
    const tiers = await screen.findByRole('group', { name: 'Buy now at the hub when short' });
    for (const tier of ['P1', 'P2', 'P3']) {
      expect(within(tiers).getByRole('button', { name: tier })).toHaveAttribute(
        'aria-pressed',
        'false'
      );
    }
    expect(
      screen.queryByRole('button', { name: /, Where do you sell\?$/ })
    ).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Restart extractors every' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Haul every' })).toBeInTheDocument();
  });

  it('toggles tiers from the keyboard and stores them, in tier order', async () => {
    const user = userEvent.setup();
    render(<PiSettingsForm />);
    const tiers = await screen.findByRole('group', { name: 'Buy now at the hub when short' });
    const p3 = within(tiers).getByRole('button', { name: 'P3' });
    p3.focus();
    await user.keyboard('{Enter}');
    await user.click(within(tiers).getByRole('button', { name: 'P2' }));
    expect(usePiSettings.getState().value.buyTiers).toEqual([2, 3]);
    await user.click(p3);
    expect(usePiSettings.getState().value.buyTiers).toEqual([2]);
    await waitFor(async () =>
      expect((await db.settings.get('piSettings'))?.value).toMatchObject({ buyTiers: [2] })
    );
  });

  it('offers the sell market only where asked, under the strip label', async () => {
    render(<PiSettingsForm showSellAt />);
    expect(await screen.findByRole('button', { name: /, Where do you sell\?$/ })).toHaveTextContent(
      'Jita'
    );
  });

  it('stores the raw types per colony and the assumed extractor rate', async () => {
    const user = userEvent.setup();
    render(<PiSettingsForm />);
    const types = await screen.findByRole('group', { name: 'P0 types per colony' });
    await user.click(within(types).getByRole('button', { name: 'One' }));
    const rate = screen.getByRole('textbox', { name: 'Assumed extractor rate' });
    await user.clear(rate);
    await user.type(rate, '4500{Enter}');
    expect(useGoalPlannerPrefs.getState().value).toEqual({
      maxP0Types: 1,
      fallbackRatePerHour: 4500,
    });
    await user.clear(rate);
    await user.type(rate, '0{Enter}');
    expect(useGoalPlannerPrefs.getState().value.fallbackRatePerHour).toBe(4500);
  });
});
