import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n from '@/i18n';
import { chooseLanguage } from '@/i18n/language';
import { LANGUAGE_HOMES } from '@/i18n/languages';
import { db } from '@/db';
import en from '@/i18n/locales/en.json';
import { LANDING_SHELL_ID } from '@/app/landingShell';
import { Login } from '@/routes/Login';

const HEADING = `${en.login.hero.heading} ${en.login.hero.headingAccent}`;

async function landingShellHtml(heading = HEADING): Promise<string> {
  const { container } = render(
    <MemoryRouter initialEntries={['/login']}>
      <Login />
    </MemoryRouter>
  );
  await screen.findByRole('heading', { level: 1, name: heading });

  const page = container.querySelector('.landing-root');
  const header = page?.querySelector(':scope > header');
  const hero = page?.querySelector(':scope > main > section')?.cloneNode(true);
  if (!page || !header || !(hero instanceof HTMLElement)) {
    throw new Error('Login no longer renders a header and a hero section');
  }
  const shell = document.createElement('div');
  shell.id = LANDING_SHELL_ID;
  shell.className = page.className;
  shell.setAttribute('inert', '');
  const main = document.createElement('main');
  main.append(hero);
  shell.append(header.cloneNode(true), main);
  return `${shell.outerHTML}\n`;
}

beforeEach(async () => {
  sessionStorage.clear();
  await db.characters.clear();
});

describe('landing shell', () => {
  it('matches the Login hero as rendered', async () => {
    await expect(await landingShellHtml()).toMatchFileSnapshot('./landingShell.snapshot.html');
  });

  it.each(LANGUAGE_HOMES)('matches the Login hero in $code', async ({ code }) => {
    await chooseLanguage(code);
    const { hero } = i18n.getResourceBundle(code, 'translation').login;
    const html = await landingShellHtml(`${hero.heading} ${hero.headingAccent}`);
    await chooseLanguage('en');
    await expect(html).toMatchFileSnapshot(`./landingShell.${code}.snapshot.html`);
  });

  it('holds the first screen and the ship as a high-priority load', async () => {
    const shell = new DOMParser().parseFromString(await landingShellHtml(), 'text/html');
    expect(shell.querySelector('h1')?.textContent).toBe(HEADING);
    expect(shell.body.textContent).toContain(en.login.hero.tagline);
    expect(
      shell.querySelector('img[src="/landing/megathron.webp"]')?.getAttribute('fetchpriority')
    ).toBe('high');
    expect(shell.querySelector('[aria-labelledby="login-preview-label"]')).toBeNull();
    expect(shell.querySelectorAll(`[id]:not(#${LANDING_SHELL_ID})`)).toHaveLength(0);
  });
});
