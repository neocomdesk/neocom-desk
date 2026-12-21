import { describe, expect, it, vi } from 'vitest';
import {
  DiscordApiError,
  DISCORD_USER_AGENT,
  discordFailure,
  discordRequest,
  sendMessage,
  statusOf,
} from './discordRest.js';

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

describe('discordFailure', () => {
  it('tells a closed DM apart from a refused permission, though both are 403', () => {
    expect(discordFailure(new DiscordApiError(403, 50007, 'Cannot send messages'))).toBe(
      'dm-closed'
    );
    expect(discordFailure(new DiscordApiError(403, 50013, 'Missing Permissions'))).toBe('denied');
  });

  it('reads a 404 as gone and anything else as other', () => {
    expect(discordFailure(new DiscordApiError(404, 10003, 'Unknown Channel'))).toBe('gone');
    expect(discordFailure(new DiscordApiError(500, undefined, 'boom'))).toBe('other');
    expect(discordFailure(new Error('network'))).toBe('other');
  });

  it('gives the status only for a Discord answer', () => {
    expect(statusOf(new DiscordApiError(429, undefined, 'slow'))).toBe(429);
    expect(statusOf(new Error('network'))).toBeUndefined();
  });
});

describe('sendMessage', () => {
  const deps = (rest: () => Promise<unknown>) => ({ rest: vi.fn(rest), log: vi.fn() });

  it('posts through postBody: cut to 1900 characters with no mentions', async () => {
    const d = deps(async () => ({}));
    expect(await sendMessage(d, APP, '9', 'x'.repeat(5000), { components: [1] })).toBe('sent');
    expect(d.rest).toHaveBeenCalledWith(APP, 'POST', '/channels/9/messages', {
      content: 'x'.repeat(1900),
      allowed_mentions: { parse: [] },
      components: [1],
    });
  });

  it('answers channel-gone for a missing or refused channel, failed otherwise', async () => {
    const gone = deps(async () => {
      throw new DiscordApiError(404, 10003, 'Unknown Channel');
    });
    const denied = deps(async () => {
      throw new DiscordApiError(403, 50001, 'Missing Access');
    });
    const down = deps(async () => {
      throw new DiscordApiError(502, undefined, 'bad gateway');
    });
    expect(await sendMessage(gone, APP, '9', 'hi')).toBe('channel-gone');
    expect(await sendMessage(denied, APP, '9', 'hi')).toBe('channel-gone');
    expect(await sendMessage(down, APP, '9', 'hi')).toBe('failed');
    expect(down.log).toHaveBeenCalledWith('Discord message not sent', {
      channelId: '9',
      status: 502,
    });
  });
});
