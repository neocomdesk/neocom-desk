import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { setUsageSink } from '@/lib/reportUsage';
import {
  DEFAULT_NOTIFICATION_PROMPT_STATE,
  NOTIFICATION_PERMISSION_PROMPT_KEY,
  useNotificationPromptState,
} from '@/features/notifications/permission';
import { NotificationExplainer } from '@/features/notifications/NotificationExplainer';
import { ExtractorAlertOffer } from './ExtractorAlertOffer';

vi.mock('@/app/loginFlow', () => ({ beginAlertsLogin: vi.fn(async () => undefined) }));
vi.mock('@/sync/webPushSupport', () => ({ webPushSupport: vi.fn(() => 'supported') }));
vi.mock('@/sync/deviceRegistration', () => ({ registerDeviceForWebPush: vi.fn() }));

const events = vi.fn();

function stubNotification(permission: NotificationPermission, answer: NotificationPermission) {
  const stub = { permission, requestPermission: vi.fn() };
  stub.requestPermission.mockImplementation(async () => {
    stub.permission = answer;
    return answer;
  });
  vi.stubGlobal('Notification', stub);
  return stub.requestPermission;
}

function renderOffer(characterIds = [7], ready = true) {
  return render(
    <MemoryRouter>
      <ExtractorAlertOffer characterIds={characterIds} ready={ready} />
    </MemoryRouter>
  );
}

const offer = () => screen.findByRole('button', { name: /alert me/i });

beforeEach(async () => {
  await db.settings.clear();
  useNotificationPromptState.setState({
    value: DEFAULT_NOTIFICATION_PROMPT_STATE,
    hydrated: false,
  });
  setUsageSink((name, properties) => events(name, properties));
  events.mockClear();
});

afterEach(() => vi.unstubAllGlobals());

describe('ExtractorAlertOffer', () => {
  it('asks the browser only on tap, then confirms and links to Settings', async () => {
    const request = stubNotification('default', 'granted');
    const user = userEvent.setup();
    const { container } = renderOffer();
    const button = await offer();
    expect(request).not.toHaveBeenCalled();
    expect(events).toHaveBeenCalledWith('extractor_alert_offer', { step: 'shown' });

    await user.click(button);
    expect(await screen.findByRole('link', { name: /notification settings/i })).toHaveAttribute(
      'href',
      '/settings/notifications'
    );
    expect(events).toHaveBeenCalledWith('extractor_alert_offer', { step: 'accepted' });

    await user.click(screen.getByRole('button', { name: /dismiss extractor/i }));
    expect(container).toBeEmptyDOMElement();
  });

  it.each(['denied', 'default'] as const)('goes away when the answer is %s', async (answer) => {
    stubNotification('default', answer);
    const user = userEvent.setup();
    const { container } = renderOffer();
    await user.click(await offer());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(events).not.toHaveBeenCalledWith('extractor_alert_offer', { step: 'accepted' });
  });

  it('dismiss also ends the bell explainer', async () => {
    stubNotification('default', 'granted');
    const user = userEvent.setup();
    renderOffer();
    await offer();
    render(<NotificationExplainer />);
    await user.click(screen.getByRole('button', { name: /dismiss extractor/i }));
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    expect(events).toHaveBeenCalledWith('extractor_alert_offer', { step: 'dismissed' });
  });

  it('stays away while colonies are loading or failed', async () => {
    stubNotification('default', 'granted');
    await useNotificationPromptState.getState().hydrate();
    const { container } = renderOffer([7], false);
    expect(container).toBeEmptyDOMElement();
  });

  it('goes away when the bell explainer is answered', async () => {
    stubNotification('default', 'granted');
    await db.characters.put({ characterId: 7, name: 'Pilot', ownerHash: 'oh', addedAt: 1 });
    const user = userEvent.setup();
    renderOffer();
    await offer();
    render(<NotificationExplainer />);
    await user.click(await screen.findByRole('button', { name: /not now/i }));
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });

  it('goes away when another tab answers', async () => {
    stubNotification('default', 'granted');
    const { container } = renderOffer();
    await offer();
    await db.settings.put({
      key: NOTIFICATION_PERMISSION_PROMPT_KEY,
      value: { seen: true, outcome: null },
    });
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it.each(['granted', 'denied'] as const)('stays away when permission is %s', async (state) => {
    stubNotification(state, state);
    await useNotificationPromptState.getState().hydrate();
    const { container } = renderOffer();
    expect(container).toBeEmptyDOMElement();
  });

  it('stays away with no running extractor', async () => {
    stubNotification('default', 'granted');
    await useNotificationPromptState.getState().hydrate();
    const { container } = renderOffer([]);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the install steps and no enable button on an iPhone', async () => {
    const { webPushSupport } = await import('@/sync/webPushSupport');
    vi.mocked(webPushSupport).mockReturnValue('requires-install');
    vi.stubGlobal('Notification', undefined);
    renderOffer();
    expect(await screen.findByText(/home screen/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /alert me/i })).toBeNull();
    vi.mocked(webPushSupport).mockReturnValue('supported');
  });
});
