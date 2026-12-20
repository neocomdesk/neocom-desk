import { describe, expect, it, vi } from 'vitest';
import { DiscordApiError, DISCORD_USER_AGENT, discordRequest } from './discordRest.js';

const APP = { id: '1', publicKey: 'k', botToken: 'tok' };

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

describe('discordRequest', () => {
  it('sends the bot token and our user agent, and returns the JSON', async () => {
    const fetchImpl = vi.fn(async () => reply(200, { id: 'm1' }));
    const out = await discordRequest(
      APP,
      'POST',
      '/channels/9/messages',
      { content: 'hi' },
      { fetchImpl }
    );
    expect(out).toEqual({ id: 'm1' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://discord.com/api/v10/channels/9/messages');
    expect(init.headers).toMatchObject({
      Authorization: 'Bot tok',
      'User-Agent': DISCORD_USER_AGENT,
    });
    expect(init.body).toBe('{"content":"hi"}');
  });

  it('returns null for 204', async () => {
    const out = await discordRequest(APP, 'PUT', '/x', undefined, {
      fetchImpl: async () => reply(204, undefined),
    });
    expect(out).toBeNull();
  });

  it('waits out a 429 once and retries', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(429, { retry_after: 0.01, message: 'slow' }))
      .mockResolvedValueOnce(reply(200, { ok: true }));
    const out = await discordRequest(APP, 'GET', '/x', undefined, {
      fetchImpl,
      sleep: async () => undefined,
    });
    expect(out).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('gives up after repeated 429s with the status and Discord’s code', async () => {
    const fetchImpl = async () => reply(429, { retry_after: 1 });
    await expect(
      discordRequest(APP, 'GET', '/x', undefined, { fetchImpl, sleep: async () => undefined })
    ).rejects.toMatchObject({ status: 429 });
  });

  it('does not wait out a long 429, and reads Retry-After when the body has none', async () => {
    const long = vi.fn(async () => reply(429, { retry_after: 60 }));
    await expect(
      discordRequest(APP, 'GET', '/x', undefined, { fetchImpl: long, sleep: async () => undefined })
    ).rejects.toMatchObject({ status: 429 });
    expect(long).toHaveBeenCalledOnce();

    const sleeps: number[] = [];
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(reply(429, {}, { 'retry-after': '2' }))
      .mockResolvedValueOnce(reply(200, { ok: true }));
    await discordRequest(APP, 'GET', '/x', undefined, {
      fetchImpl,
      sleep: async (ms) => void sleeps.push(ms),
    });
    expect(sleeps).toEqual([2000]);
  });

  it('throws DiscordApiError carrying Discord’s error code', async () => {
    const fetchImpl = async () =>
      reply(403, { code: 50007, message: 'Cannot send messages to this user' });
    const err = await discordRequest(APP, 'POST', '/x', {}, { fetchImpl }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DiscordApiError);
    expect(err).toMatchObject({ status: 403, code: 50007 });
  });
});
