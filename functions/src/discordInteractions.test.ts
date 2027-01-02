import { generateKeyPairSync, sign } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  InteractionType,
  ResponseType,
  answerInteraction,
  deferReply,
  ephemeralReply,
  type InteractionHandlers,
} from './discordInteractions.js';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const der = publicKey.export({ format: 'der', type: 'spki' });
const APP = {
  id: '111',
  publicKey: der.subarray(der.length - 32).toString('hex'),
  botToken: 'bot',
};

function request(interaction: unknown, overrides: { signature?: string; timestamp?: string } = {}) {
  const rawBody = JSON.stringify(interaction);
  const timestamp = overrides.timestamp ?? String(Math.floor(Date.now() / 1000));
  return {
    rawBody,
    signature:
      overrides.signature ??
      sign(null, Buffer.from(timestamp + rawBody), privateKey).toString('hex'),
    timestamp,
  };
}

const ping = { type: InteractionType.Ping, application_id: '111' };

describe('answerInteraction', () => {
  it('routes autocomplete to its command, and answers no choices for an unknown one', async () => {
    const typed = (name: string) =>
      request({ type: InteractionType.Autocomplete, application_id: '111', data: { name } });
    const choices = [{ name: 'Gila', value: 'Gila' }];
    const handlers: InteractionHandlers = {
      autocomplete: {
        price: async () => ({ type: ResponseType.Autocomplete, data: { choices } }),
      },
    };
    expect((await answerInteraction(typed('price'), [APP], handlers)).body).toEqual({
      type: ResponseType.Autocomplete,
      data: { choices },
    });
    expect((await answerInteraction(typed('nope'), [APP], handlers)).body).toEqual({
      type: ResponseType.Autocomplete,
      data: { choices: [] },
    });
  });

  it('answers a signed PING with PONG', async () => {
    const res = await answerInteraction(request(ping), [APP], {});
    expect(res).toEqual({ status: 200, body: { type: ResponseType.Pong } });
  });

  it('rejects a bad signature, a missing signature and an unknown application', async () => {
    const bad = request(ping, { signature: 'ab'.repeat(64) });
    expect((await answerInteraction(bad, [APP], {})).status).toBe(401);
    expect(
      (await answerInteraction({ ...request(ping), signature: undefined }, [APP], {})).status
    ).toBe(401);
    const other = request({ ...ping, application_id: '999' });
    expect((await answerInteraction(other, [APP], {})).status).toBe(401);
  });

  it('rejects a replayed request outside the five minute window and a non-numeric timestamp', async () => {
    const old = String(Math.floor(Date.now() / 1000) - 301);
    expect((await answerInteraction(request(ping, { timestamp: old }), [APP], {})).status).toBe(
      401
    );
    expect((await answerInteraction(request(ping, { timestamp: 'soon' }), [APP], {})).status).toBe(
      401
    );
  });

  it('rejects a signed body with no numeric type', async () => {
    const odd = { application_id: '111' };
    expect((await answerInteraction(request(odd), [APP], {})).status).toBe(401);
  });

  it('rejects a body that is not JSON even when signed', async () => {
    const rawBody = 'nope';
    const stamp = String(Math.floor(Date.now() / 1000));
    const sig = sign(null, Buffer.from(stamp + rawBody), privateKey).toString('hex');
    expect(
      (await answerInteraction({ rawBody, signature: sig, timestamp: stamp }, [APP], {})).status
    ).toBe(401);
  });

  it('routes a slash command by name and a component by custom_id prefix', async () => {
    const handlers: InteractionHandlers = {
      commands: {
        tax: vi.fn(async () => ({ type: ResponseType.Message, data: { content: 'tax' } })),
      },
      components: {
        'discord-link': vi.fn(async () => ({
          type: ResponseType.Message,
          data: { content: 'link' },
        })),
      },
    };
    const command = { type: InteractionType.Command, application_id: '111', data: { name: 'tax' } };
    expect((await answerInteraction(request(command), [APP], handlers)).body).toMatchObject({
      data: { content: 'tax' },
    });
    const component = {
      type: InteractionType.Component,
      application_id: '111',
      data: { custom_id: 'discord-link:abc' },
    };
    expect((await answerInteraction(request(component), [APP], handlers)).body).toMatchObject({
      data: { content: 'link' },
    });
  });

  it('tells the user quietly when nothing handles an interaction', async () => {
    const command = {
      type: InteractionType.Command,
      application_id: '111',
      data: { name: 'nope' },
    };
    const res = await answerInteraction(request(command), [APP], {});
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ type: ResponseType.Message, data: { flags: 64 } });
  });

  it('answers the user, not Discord’s error screen, when a handler throws', async () => {
    const handlers: InteractionHandlers = {
      commands: {
        tax: async () => {
          throw new Error('boom');
        },
      },
    };
    const command = { type: InteractionType.Command, application_id: '111', data: { name: 'tax' } };
    const onError = vi.fn();
    const res = await answerInteraction(request(command), [APP], handlers, { onError });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { flags: 64 } });
    expect(onError).toHaveBeenCalledOnce();
  });

  it('acknowledges a slow answer first, then edits it in, before finishing the request', async () => {
    const sent: { method: string; path: string; body?: unknown }[] = [];
    const rest = vi.fn(async (_app: unknown, method: string, path: string, body?: unknown) => {
      sent.push({ method, path, body });
      return null;
    });
    const handlers: InteractionHandlers = {
      commands: { tax: async () => deferReply(async () => ephemeralReply('you owe nothing')) },
    };
    const command = {
      type: InteractionType.Command,
      id: '222',
      token: 'tok',
      application_id: '111',
      data: { name: 'tax' },
    };
    const res = await answerInteraction(request(command), [APP], handlers, { rest });
    expect(res).toEqual({ status: 202, body: null });
    expect(sent).toEqual([
      {
        method: 'POST',
        path: '/interactions/222/tok/callback',
        body: { type: ResponseType.DeferredMessage, data: { flags: 64 } },
      },
      {
        method: 'PATCH',
        path: '/webhooks/111/tok/messages/@original',
        body: { content: 'you owe nothing', allowed_mentions: { parse: [] } },
      },
    ]);
  });

  it('edits in the error line when the slow part fails', async () => {
    const bodies: unknown[] = [];
    const rest = async (_app: unknown, _method: string, _path: string, body?: unknown) => {
      bodies.push(body);
      return null;
    };
    const onError = vi.fn();
    const handlers: InteractionHandlers = {
      commands: {
        tax: async () =>
          deferReply(async () => {
            throw new Error('boom');
          }),
      },
    };
    const command = {
      type: InteractionType.Command,
      id: '222',
      token: 'tok',
      application_id: '111',
      data: { name: 'tax' },
    };
    await answerInteraction(request(command), [APP], handlers, { rest, onError });
    expect(bodies[1]).toMatchObject({ content: expect.stringContaining('Something went wrong') });
    expect(onError).toHaveBeenCalledOnce();
  });

  it('answers inline when acknowledging through the callback fails', async () => {
    const onError = vi.fn();
    const rest = async (_app: unknown, method: string) => {
      if (method === 'POST') throw new Error('down');
      return null;
    };
    const handlers: InteractionHandlers = {
      commands: { tax: async () => deferReply(async () => ephemeralReply('inline')) },
    };
    const command = {
      type: InteractionType.Command,
      id: '222',
      token: 'tok',
      application_id: '111',
      data: { name: 'tax' },
    };
    const res = await answerInteraction(request(command), [APP], handlers, { rest, onError });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ data: { content: 'inline' } });
    expect(onError).toHaveBeenCalledOnce();
  });

  it('answers inline when it cannot acknowledge first', async () => {
    const handlers: InteractionHandlers = {
      commands: { tax: async () => deferReply(async () => ephemeralReply('inline')) },
    };
    const command = { type: InteractionType.Command, application_id: '111', data: { name: 'tax' } };
    expect((await answerInteraction(request(command), [APP], handlers)).body).toMatchObject({
      data: { content: 'inline' },
    });
  });
});
