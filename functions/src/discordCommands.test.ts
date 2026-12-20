import { describe, expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import { COMMAND_NAME, DISCORD_COMMANDS, connectCommandHandler } from './discordCommands.js';
import { InteractionType, type Interaction } from './discordInteractions.js';
import { canManageGuild } from './discordInstallStore.js';

const APP = { id: '1', publicKey: 'k', botToken: 't' };

const interaction = (
  over: Partial<Interaction> = {},
  code: string | null = 'ABCD2345'
): Interaction => ({
  type: InteractionType.Command,
  application_id: '1',
  guild_id: '900000000000000001',
  member: { permissions: '32', user: { id: '700000000000000001' } },
  data: {
    name: COMMAND_NAME,
    options: [{ name: 'connect', options: code ? [{ name: 'code', value: code }] : [] }],
  },
  ...over,
});

const handler = () =>
  connectCommandHandler(
    {} as Firestore,
    () => 0,
    async () => null,
    () => undefined
  );

describe('canManageGuild', () => {
  it('accepts Manage Server or Administrator and nothing else', () => {
    expect(canManageGuild('32')).toBe(true);
    expect(canManageGuild('8')).toBe(true);
    expect(canManageGuild('2147483648')).toBe(false);
    expect(canManageGuild(undefined)).toBe(false);
    expect(canManageGuild('nope')).toBe(false);
  });
});

describe('connect command', () => {
  it('is registered for managers only, in servers only', () => {
    expect(DISCORD_COMMANDS[0]).toMatchObject({
      name: COMMAND_NAME,
      dm_permission: false,
      default_member_permissions: '32',
    });
  });

  it('refuses a caller without Manage Server before touching the database', async () => {
    const res = await handler()(
      interaction({ member: { permissions: '0', user: { id: '7' } } }),
      APP
    );
    expect(res.data).toMatchObject({ flags: 64 });
    expect(String(res.data?.content)).toContain('Manage Server');
  });

  it('asks for a server and a code', async () => {
    const res = await handler()(interaction({ guild_id: undefined }), APP);
    expect(String(res.data?.content)).toContain('server');
    const noCode = await handler()(interaction({}, null), APP);
    expect(String(noCode.data?.content)).toContain('code');
  });

  it('never lets a reply ping anyone', async () => {
    const res = await handler()(interaction({ guild_id: undefined }), APP);
    expect(res.data).toMatchObject({ allowed_mentions: { parse: [] } });
  });
});
