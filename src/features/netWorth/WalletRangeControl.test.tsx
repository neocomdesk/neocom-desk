import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { db } from '@/db';
import { stubViewport } from '@/test/viewport';
import { WalletRangeControl } from './WalletRangeControl';
import { useWalletRange } from './walletRange';

beforeEach(async () => {
  stubViewport(() => true);
  useWalletRange.setState({ value: '30', hydrated: false });
  await db.settings.put({ key: 'walletRange', value: '365' });
});

describe('WalletRangeControl', () => {
  it('opens on the range picked last time', async () => {
    render(<WalletRangeControl />);
    expect(await screen.findByRole('button', { name: '1y', pressed: true })).toBeInTheDocument();
  });
});
