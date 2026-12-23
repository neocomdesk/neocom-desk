// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import en from '@/i18n/locales/en.json';
import indexHtml from '/index.html?raw';
import { LANGUAGE_HOMES } from '@/i18n/languages';
import { languageHomeHtml, publicPageHtml } from './publicPageHtml';

const page = { path: 'share/map', title: 'Map & more — App', description: 'A "free" map' };

describe('publicPageHtml', () => {
  it('gives the page its own title and description, escaped', () => {
    const html = publicPageHtml(indexHtml, page);
    expect(html).toContain('<title>Map &amp; more — App</title>');
    expect(html).toMatch(/name="description"\s+content="A &quot;free&quot; map"/);
    expect(html).toContain('property="og:title" content="Map &amp; more — App"');
    expect(html).toMatch(/property="og:description"\s+content="A &quot;free&quot; map"/);
    expect(html).not.toContain('content="Free EVE Online companion app');
  });

  it('fails the build when index.html loses a tag it replaces', () => {
    expect(() => publicPageHtml('<html></html>', page)).toThrow(/no match/);
  });
});

describe('languageHomeHtml', () => {
  const locales = import.meta.glob<{ default: typeof en }>('../i18n/locales/*.json', {
    eager: true,
  });

  it.each(LANGUAGE_HOMES)('gives $code its own language, text, hero and address', ({ code }) => {
    const { app } = locales[`../i18n/locales/${code}.json`].default;
    const url = `https://neocomdesk.com/${code}/`;
    const html = languageHomeHtml(indexHtml, {
      code,
      url,
      title: app.landingTitle,
      description: app.landingDescription,
      shell: '<div>hero</div>',
    });
    const page = new DOMParser().parseFromString(html, 'text/html');
    expect(app.landingDescription).not.toBe(en.app.landingDescription);
    expect(page.documentElement.lang).toBe(code);
    expect(page.title).toBe(app.landingTitle);
    expect(page.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
    expect(page.querySelector('template')?.innerHTML).toBe('<div>hero</div>');
    const data = JSON.parse(page.querySelector('[type="application/ld+json"]')!.textContent!);
    expect(data).toMatchObject({ url, description: app.landingDescription });
  });

  it('keeps the English description in step with index.html', () => {
    expect(indexHtml).toContain(`content="${en.app.landingDescription}"`);
  });
});
