import { afterEach, describe, expect, it, vi } from 'vitest';
import { appUrlOf, DEFAULT_APP_URL, findDiscordApp, parseDiscordApps } from './discordApps.js';

describe('parseDiscordApps', () => {
  it('reads the apps from the env JSON and skips malformed entries', () => {
    const raw = JSON.stringify([
      { id: '1', publicKey: 'a', botToken: 't' },
      { id: '', publicKey: 'a', botToken: 't' },
      { id: '2', publicKey: 'a' },
      'nope',
    ]);
    expect(parseDiscordApps(raw)).toEqual([{ id: '1', publicKey: 'a', botToken: 't' }]);
  });

  it('keeps an https app address and drops any other', () => {
    const raw = JSON.stringify([
      { id: '1', publicKey: 'a', botToken: 't', appUrl: 'https://dev.neocomdesk.com/' },
      { id: '2', publicKey: 'a', botToken: 't', appUrl: 'http://evil.example' },
    ]);
    expect(parseDiscordApps(raw)).toEqual([
      { id: '1', publicKey: 'a', botToken: 't', appUrl: 'https://dev.neocomdesk.com' },
      { id: '2', publicKey: 'a', botToken: 't' },
    ]);
  });

  it('treats a missing or broken value as no apps', () => {
    expect(parseDiscordApps(undefined)).toEqual([]);
    expect(parseDiscordApps('{')).toEqual([]);
    expect(parseDiscordApps('{"id":"1"}')).toEqual([]);
  });

  it('finds an app by application id only', () => {
    const apps = [{ id: '1', publicKey: 'a', botToken: 't' }];
    expect(findDiscordApp(apps, '1')).toBe(apps[0]);
    expect(findDiscordApp(apps, '2')).toBeNull();
    expect(findDiscordApp(apps, 1)).toBeNull();
  });
});

describe('appUrlOf', () => {
  afterEach(() => vi.unstubAllEnvs());
  const app = { id: '1', publicKey: 'a', botToken: 't' };

  it('prefers the app URL so the dev bot links to the dev app', () => {
    vi.stubEnv('APP_URL', 'https://neocomdesk.com');
    expect(appUrlOf({ ...app, appUrl: 'https://dev.neocomdesk.com' })).toBe(
      'https://dev.neocomdesk.com'
    );
  });

  it('falls back to APP_URL, then the production app', () => {
    vi.stubEnv('APP_URL', 'https://staging.neocomdesk.com');
    expect(appUrlOf(app)).toBe('https://staging.neocomdesk.com');
    vi.stubEnv('APP_URL', undefined);
    expect(appUrlOf(app)).toBe(DEFAULT_APP_URL);
  });
});
