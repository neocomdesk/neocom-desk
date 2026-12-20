import { describe, expect, it, vi } from 'vitest';
import {
  DISCORD_FUNCTION_URL,
  DISCORD_MAX_BODY_BYTES,
  handleDiscordRequest,
} from './discordProxy.mjs';
import worker from './index.mjs';

const post = (body, headers = {}) =>
  new Request('https://api.example/discord', { method: 'POST', body, headers });

const upstreamOk = () => vi.fn(async () => Response.json({ type: 1 }));

describe('discord proxy', () => {
  it('passes the exact body and Discord’s signature headers to the function', async () => {
    const fetchFn = upstreamOk();
    const res = await handleDiscordRequest(
      post('{"type":1}', {
        'x-signature-ed25519': 'ab',
        'x-signature-timestamp': '17',
        'x-forwarded-for': 'spoofed',
      }),
      fetchFn
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ type: 1 });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(DISCORD_FUNCTION_URL);
    expect(new TextDecoder().decode(init.body)).toBe('{"type":1}');
    expect(init.headers.get('x-signature-ed25519')).toBe('ab');
    expect(init.headers.get('x-signature-timestamp')).toBe('17');
    expect(init.headers.get('x-forwarded-for')).toBeNull();
  });

  it('returns the function’s status, such as a 401 for a bad signature', async () => {
    const res = await handleDiscordRequest(
      post('{}'),
      async () => new Response('{"error":"x"}', { status: 401 })
    );
    expect(res.status).toBe(401);
  });

  it('refuses other methods and oversized bodies without calling the function', async () => {
    const fetchFn = upstreamOk();
    const get = await handleDiscordRequest(new Request('https://api.example/discord'), fetchFn);
    expect(get.status).toBe(405);
    const big = await handleDiscordRequest(post('x'.repeat(DISCORD_MAX_BODY_BYTES + 1)), fetchFn);
    expect(big.status).toBe(413);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('answers 502 when the function is unreachable or too slow', async () => {
    const res = await handleDiscordRequest(post('{}'), async () => {
      throw new Error('down');
    });
    expect(res.status).toBe(502);
  });

  it('is routed by path and never goes through the short-link rate limit', async () => {
    const limit = vi.fn(async () => ({ success: false }));
    const original = globalThis.fetch;
    globalThis.fetch = upstreamOk();
    try {
      const res = await worker.fetch(post('{}'), { PROXY_SECRET: 's', LIMITER: { limit } });
      expect(res.status).toBe(200);
      expect(limit).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = original;
    }
  });
});
