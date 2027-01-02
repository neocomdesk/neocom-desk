import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import en from '@/i18n/locales/en.json';
import { DiscordLinkPage } from './DiscordLinkPage';
import { setDiscordLinkBackend, type DiscordLinkBackend } from './discordLinkClient';

const t = en.discord;
const PREVIEW = { discordName: 'Ripley', guildName: 'Mining Co', expiresAt: 0 };
const CHARACTERS = [
  { characterId: 90000001, name: 'Arden Kessil' },
  { characterId: 90000011, name: 'Mira Voskane' },
];

const failure = (reason: string) => Object.assign(new Error(reason), { details: { reason } });

function backend(over: Partial<DiscordLinkBackend> = {}): DiscordLinkBackend {
  return {
    preview: vi.fn(async () => PREVIEW),
    link: vi.fn(async () => ({
      guildName: 'Mining Co',
      role: 'corpMember' as const,
      renamed: true,
      roleSet: true,
      apply: null,
    })),
    listMine: vi.fn(async () => []),
    unlink: vi.fn(async () => undefined),
    setDmOff: vi.fn(),
    ...over,
  };
}

function renderPage(characters = CHARACTERS, onSignIn = vi.fn()) {
  render(
    <MemoryRouter>
      <DiscordLinkPage token="tok" characters={characters} signingIn={false} onSignIn={onSignIn} />
    </MemoryRouter>
  );
  return onSignIn;
}

afterEach(() => setDiscordLinkBackend(null));

describe('DiscordLinkPage', () => {
  it.each([
    ['link-expired', t.link.dead.expired],
    ['bad-link', t.link.dead.bad],
    ['no-install', t.link.dead.gone],
  ])('says why a %s link is dead and how to get a new one', async (reason, title) => {
    setDiscordLinkBackend(backend({ preview: vi.fn(async () => Promise.reject(failure(reason))) }));
    renderPage();
    expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getByText(t.link.dead.hint)).toBeInTheDocument();
  });

  it('asks a pilot with no Character in the app to sign in with EVE', async () => {
    setDiscordLinkBackend(backend());
    const onSignIn = renderPage([]);
    await userEvent.click(await screen.findByRole('button', { name: t.link.signIn }));
    expect(onSignIn).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: t.link.action })).not.toBeInTheDocument();
  });

  it('confirms with the Discord name, server and the picked Character, then links it', async () => {
    const api = backend();
    setDiscordLinkBackend(api);
    renderPage();
    expect(
      await screen.findByText('Link Ripley in Mining Co to Arden Kessil?')
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Mira Voskane/ }));
    expect(screen.getByText('Link Ripley in Mining Co to Mira Voskane?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: t.link.action }));
    expect(api.link).toHaveBeenCalledWith(90000011, 'tok', undefined);
    expect(await screen.findByText(t.linked.role.corpMember)).toBeInTheDocument();
    expect(screen.getByText('Ripley is linked to Mira Voskane in Mining Co.')).toBeInTheDocument();
  });

  it('shows an outsider the Vetting invite and says when the bot could not rename', async () => {
    setDiscordLinkBackend(
      backend({
        link: vi.fn(async () => ({
          guildName: 'Mining Co',
          role: 'public' as const,
          renamed: false,
          roleSet: true,
          apply: { corporationId: 98000001, invite: 'ABCDEFGHJKLM' },
        })),
      })
    );
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: t.link.action }));
    expect(await screen.findByText(t.linked.renameFailed)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.linked.apply })).toHaveAttribute(
      'href',
      '/apply/98000001?invite=ABCDEFGHJKLM'
    );
  });

  it('keeps the confirmation open with a reason when the link expires before Link', async () => {
    setDiscordLinkBackend(
      backend({ link: vi.fn(async () => Promise.reject(failure('link-expired'))) })
    );
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: t.link.action }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t.link.dead.expired);
  });
});
