import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { ChangelogPanel } from './ChangelogPanel';

describe('ChangelogPanel', () => {
  it('opens the newest entry only, and opens an older one on request', async () => {
    render(<ChangelogPanel />);
    const [newest, older] = await screen.findAllByRole('button', { name: /, \d{4}$/ });
    expect(newest).toHaveAttribute('aria-expanded', 'true');
    expect(older).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(older!);
    expect(older).toHaveAttribute('aria-expanded', 'true');
  });
});
