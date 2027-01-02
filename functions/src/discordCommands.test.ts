import { describe, expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import {
  COMMAND_NAME,
  DISCONNECT,
  DISCORD_COMMANDS,
  POST_LINK_BUTTON,
  connectCommandHandler,
  disconnectButtonHandler,
  disconnectCommandHandler,
} from './discordCommands.js';
import { subcommandHandler, InteractionType, type Interaction } from './discordInteractions.js';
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

const handler = () => connectCommandHandler({} as Firestore, () => 0);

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

describe('disconnect command', () => {
  const stranger = { member: { permissions: '0', user: { id: '7' } } };

  it('refuses a caller without Manage Server on the command and on the button', async () => {
    const db = {} as Firestore;
    for (const handle of [disconnectCommandHandler(db), disconnectButtonHandler(db)]) {
      const res = await handle(interaction(stranger), APP);
      expect(String(res.data?.content)).toContain('Manage Server');
      expect(res.data).not.toHaveProperty('components');
    }
  });
});

describe('neocomdesk command', () => {
  it('registers connect, post-link-button and disconnect as subcommands', () => {
    expect(DISCORD_COMMANDS[0]?.options?.map((o) => o.name)).toEqual([
      'connect',
      POST_LINK_BUTTON,
      DISCONNECT,
    ]);
  });

  it('registers the member commands for everyone in the server, never in DMs', () => {
    const member = DISCORD_COMMANDS.slice(1, 5);
    expect(member.map((c) => c.name)).toEqual(['tax', 'srp', 'pops', 'ops']);
    for (const command of member) {
      expect(command).not.toHaveProperty('default_member_permissions');
      expect(command.dm_permission).toBe(false);
    }
  });

  it('routes each subcommand to its handler and answers an unknown one', async () => {
    const seen: string[] = [];
    const routed = subcommandHandler({
      connect: async () => (seen.push('connect'), { type: 4 }),
      [POST_LINK_BUTTON]: async () => (seen.push('post'), { type: 4 }),
    });
    await routed(interaction(), APP);
    await routed(
      interaction({ data: { name: COMMAND_NAME, options: [{ name: POST_LINK_BUTTON }] } }),
      APP
    );
    const unknown = await routed(
      interaction({ data: { name: COMMAND_NAME, options: [{ name: 'toString' }] } }),
      APP
    );
    expect(seen).toEqual(['connect', 'post']);
    expect(unknown.data).toMatchObject({ flags: 64 });
  });
});

describe('link command', () => {
  it('is the only command offered to a user install, in servers and DMs', () => {
    const userInstallable = DISCORD_COMMANDS.filter((c) => c.integration_types.includes(1));
    expect(userInstallable.map((c) => [c.name, c.contexts])).toEqual([['link', [0, 1, 2]]]);
  });
});
