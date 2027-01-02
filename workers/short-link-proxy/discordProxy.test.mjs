import { describe, expect, it, vi } from 'vitest';
import {
  DISCORD_API_URL,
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
      {},
      fetchFn
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ type: 1 });
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe(DISCORD_FUNCTION_URL);
    expect(init.body).toBe('{"type":1}');
    expect(init.headers.get('x-signature-ed25519')).toBe('ab');
    expect(init.headers.get('x-signature-timestamp')).toBe('17');
    expect(init.headers.get('x-forwarded-for')).toBeNull();
  });

  it('returns the function’s status, such as a 401 for a bad signature', async () => {
    const res = await handleDiscordRequest(
      post('{}'),
      {},
      async () => new Response('{"error":"x"}', { status: 401 })
    );
    expect(res.status).toBe(401);
  });

  it('refuses other methods and oversized bodies without calling the function', async () => {
    const fetchFn = upstreamOk();
    const get = await handleDiscordRequest(new Request('https://api.example/discord'), {}, fetchFn);
    expect(get.status).toBe(405);
    const big = await handleDiscordRequest(
      post('x'.repeat(DISCORD_MAX_BODY_BYTES + 1)),
      {},
      fetchFn
    );
    expect(big.status).toBe(413);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('answers 502 when the function is unreachable or too slow', async () => {
    const res = await handleDiscordRequest(post('{}'), {}, async () => {
      throw new Error('down');
    });
    expect(res.status).toBe(502);
  });

  describe('a function too slow for Discord’s deadline', () => {
    const command = JSON.stringify({ type: 2, application_id: '12', token: 'tok' });

    const signed = { 'x-signature-ed25519': 'ab', 'x-signature-timestamp': '17' };

    async function slow(upstream, { body = command, headers = signed, edit = [200] } = {}) {
      const pending = [];
      const fetchFn = vi.fn((url) =>
        url === DISCORD_FUNCTION_URL
          ? new Promise((resolve, reject) =>
              setTimeout(() => Promise.resolve().then(upstream).then(resolve, reject), 20)
            )
          : Promise.resolve(new Response('{}', { status: edit.shift() ?? 200 }))
      );
      const res = await handleDiscordRequest(
        post(body, headers),
        { waitUntil: (work) => pending.push(work) },
        fetchFn,
        { deferAfterMs: 1, retryMs: 1 }
      );
      await Promise.all(pending);
      return { res, edits: fetchFn.mock.calls.slice(1) };
    }

    it('answers "thinking" and then edits in the function’s reply', async () => {
      const { res, edits } = await slow(() =>
        Response.json({ type: 4, data: { content: 'done', flags: 64 } })
      );
      expect(await res.json()).toEqual({ type: 5, data: { flags: 64 } });
      expect(edits).toHaveLength(1);
      expect(edits[0][0]).toBe(`${DISCORD_API_URL}/webhooks/12/tok/messages/@original`);
      expect(JSON.parse(edits[0][1].body)).toEqual({ content: 'done' });
    });

    it('says so when the function fails', async () => {
      const { edits } = await slow(() => new Response('', { status: 500 }));
      expect(JSON.parse(edits[0][1].body).content).toMatch(/went wrong/);
    });

    it('says so when the function never answers', async () => {
      const { edits } = await slow(() => Promise.reject(new Error('down')));
      expect(JSON.parse(edits[0][1].body).content).toMatch(/went wrong/);
    });

    it('tries the edit again when Discord has not registered the deferral yet', async () => {
      const { edits } = await slow(() => Response.json({ type: 4, data: { content: 'done' } }), {
        edit: [404],
      });
      expect(edits).toHaveLength(2);
    });

    it('answers a slow autocomplete with no choices, never a deferral or an edit', async () => {
      const body = JSON.stringify({ type: 4, application_id: '12', token: 'tok' });
      const { res, edits } = await slow(() => Response.json({ type: 8, data: { choices: [] } }), {
        body,
      });
      expect(await res.json()).toEqual({ type: 8, data: { choices: [] } });
      expect(edits).toEqual([]);
    });

    it('never defers a PING or an unsigned request', async () => {
      const ping = JSON.stringify({ type: 1, application_id: '12', token: 'tok' });
      for (const options of [{ body: ping }, { headers: {} }]) {
        const { res, edits } = await slow(() => new Response('{}', { status: 401 }), options);
        expect(res.status).toBe(401);
        expect(edits).toEqual([]);
      }
    });

    it('edits nothing when the function answered Discord itself or refused it', async () => {
      for (const status of [202, 401]) {
        const { edits } = await slow(() => new Response(null, { status }));
        expect(edits).toEqual([]);
      }
    });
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
