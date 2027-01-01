import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { FeedbackDialog } from './FeedbackDialog';

const callRouted = vi.hoisted(() => vi.fn());
vi.mock('@/sync/routedCallable', () => ({ callRouted }));

describe('FeedbackDialog', () => {
  beforeEach(() => {
    callRouted.mockReset();
  });

  it('keeps the text when sending fails', async () => {
    callRouted.mockRejectedValue(new Error('down'));
    render(<FeedbackDialog request={{ page: '/wallet/balance' }} />);
    const box = screen.getByRole('textbox', { name: 'What happened?' });
    await userEvent.type(box, 'It broke');
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(box).toHaveValue('It broke');
  });

  it('strips a sign-in code and a removed page before sending', async () => {
    callRouted.mockResolvedValue({});
    render(<FeedbackDialog request={{ page: '/wallet/balance' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Don’t send the page' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'What happened?' }),
      'https://x.test/callback?code=SECRET123'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Send' }));
    await vi.waitFor(() => expect(callRouted).toHaveBeenCalled());
    const sent = callRouted.mock.calls[0][1];
    expect(sent.message).not.toContain('SECRET123');
    expect(sent).not.toHaveProperty('page');
  });
});
