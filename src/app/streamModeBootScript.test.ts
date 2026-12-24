// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import indexHtml from '/index.html?raw';
import { FONT_SCALE_MIRROR_KEY, rootFontScale, useFontScale } from '@/lib/fontScale';
import { isStreamMode, STREAM_MODE_ATTR } from '@/lib/streamMode';
import { LANDING_SHELL_ATTR } from './landingShell';

const HEAD_SCRIPTS = ['stream-mode-boot', 'font-scale-boot', 'landing-shell-gate'];

function boot(url: string): void {
  window.history.replaceState(null, '', url);
  const head = new DOMParser().parseFromString(indexHtml, 'text/html').head;
  for (const script of head.querySelectorAll('script')) {
    if (HEAD_SCRIPTS.includes(script.id)) (0, eval)(script.textContent);
  }
}

function reset(): void {
  localStorage.clear();
  const root = document.documentElement;
  root.removeAttribute(STREAM_MODE_ATTR);
  root.removeAttribute(LANDING_SHELL_ATTR);
  root.style.fontSize = '';
}

beforeEach(reset);
afterEach(reset);

describe('index.html stream-mode boot script', () => {
  it('is a classic, blocking script ahead of the two it switches off', () => {
    const head = new DOMParser().parseFromString(indexHtml, 'text/html').head;
    const ids = [...head.querySelectorAll('script')].map((s) => s.id);
    expect(ids.filter((id) => HEAD_SCRIPTS.includes(id))).toEqual(HEAD_SCRIPTS);
    expect(head.querySelector('#stream-mode-boot')?.getAttributeNames()).toEqual(['id']);
  });

  it.each(['/?embed=1', '/market/browser?type=34&embed=1', '/?info=type-34&embed=1'])(
    'turns stream mode on for %s',
    (url) => {
      boot(url);
      expect(isStreamMode()).toBe(true);
    }
  );

  it.each(['/', '/?embed=0', '/?info=embed-1', '/?embedded=1'])('leaves %s alone', (url) => {
    boot(url);
    expect(isStreamMode()).toBe(false);
  });

  it('keeps the landing page out of stream mode only', () => {
    boot('/?embed=1');
    expect(document.documentElement.hasAttribute(LANDING_SHELL_ATTR)).toBe(false);
    boot('/');
  });

  it('leaves the text size to the stream stylesheet, whatever size is stored', async () => {
    localStorage.setItem(FONT_SCALE_MIRROR_KEY, '1.25');
    boot('/?embed=1');
    expect(document.documentElement.style.fontSize).toBe('');
    await useFontScale.getState().setValue(1.25);
    expect(document.documentElement.style.fontSize).toBe('');
    expect(rootFontScale()).toBe(1);
  });
});
