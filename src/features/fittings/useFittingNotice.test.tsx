import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@/i18n';
import { MESSAGE_MS, NOTICE_MS } from '@/components/ui/useTimedToast';
import { useFittingNotice } from './useFittingNotice';

function Page() {
  const { notify, toast } = useFittingNotice();
  return (
    <main>
      <button onClick={() => notify('Loaded', { durationMs: MESSAGE_MS })}>load</button>
      <button onClick={() => notify('Copy failed', { tone: 'danger' })}>copy</button>
      {toast}
    </main>
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('useFittingNotice', () => {
  it('shows the notice outside the page flow, then dismisses it on its own clock', () => {
    render(<Page />);
    press('load');
    expect(screen.getByRole('main')).not.toHaveTextContent('Loaded');
    expect(screen.getByText('Loaded')).toBeInTheDocument();
    pass(MESSAGE_MS - 1);
    expect(screen.queryAllByText('Loaded')).not.toHaveLength(0);
    pass(1);
    expect(screen.queryAllByText('Loaded')).toHaveLength(0);
  });

  it('restarts the clock when the same notice is raised again', () => {
    render(<Page />);
    press('load');
    pass(MESSAGE_MS - 1000);
    press('load');
    pass(MESSAGE_MS - 1000);
    expect(screen.queryAllByText('Loaded')).not.toHaveLength(0);
    pass(1000);
    expect(screen.queryAllByText('Loaded')).toHaveLength(0);
  });

  it('replaces one notice with the next, on the clock of the new one', () => {
    render(<Page />);
    press('load');
    press('copy');
    pass(1);
    expect(screen.queryAllByText('Loaded')).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('Error: Copy failed');
    pass(NOTICE_MS);
    expect(screen.queryAllByText('Copy failed')).toHaveLength(0);
  });
});
