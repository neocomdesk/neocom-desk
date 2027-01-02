import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import en from '@/i18n/locales/en.json';
import type { DiscordAlertsState } from '../../../functions/src/discordInstallModel';
import { DiscordAlerts } from './DiscordAlertsPanel';
import { setDiscordAlertsBackend, type DiscordAlertsBackend } from './discordAlertsClient';

const t = en.discord.alerts;

function backend(state: DiscordAlertsState): DiscordAlertsBackend {
  return {
    read: vi.fn(async () => state),
    save: vi.fn(async () => undefined),
    test: vi.fn(async () => ({ delivered: true })),
    unlink: vi.fn(async () => undefined),
  };
}

const linked = (refused = false): DiscordAlertsState => ({
  linked: true,
  discordName: 'kesh',
  events: [],
  refused,
});

afterEach(() => setDiscordAlertsBackend(null));

describe('DiscordAlerts', () => {
  it('says how to link when not linked', async () => {
    setDiscordAlertsBackend(backend({ linked: false }));
    render(<DiscordAlerts characterId={10} />);
    expect(await screen.findByText('/link')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.linkedAlready }));
    expect(await screen.findByText(t.notLinkedYet)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('starts every kind off and saves the one ticked', async () => {
    const api = backend(linked());
    setDiscordAlertsBackend(api);
    render(<DiscordAlerts characterId={10} />);
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes.every((box) => !(box as HTMLInputElement).checked)).toBe(true);
    await userEvent.click(boxes[0]!);
    expect(api.save).toHaveBeenCalledWith(10, expect.any(Set));
    expect(boxes[0]).toBeChecked();
  });

  it('shows how to fix a refused message and clears it once a test arrives', async () => {
    setDiscordAlertsBackend(backend(linked(true)));
    render(<DiscordAlerts characterId={10} />);
    expect(await screen.findByText(t.refused)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.test }));
    expect(await screen.findByText(t.testSent)).toBeInTheDocument();
    expect(screen.queryByText(t.refused)).not.toBeInTheDocument();
  });
});
