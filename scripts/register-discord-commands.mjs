import { readFileSync } from 'node:fs';

const apps = JSON.parse(readFileSync(0, 'utf8'));
const { DISCORD_COMMANDS } = await import('../functions/lib/discordCommands.js');

for (const app of apps) {
  const res = await fetch(`https://discord.com/api/v10/applications/${app.id}/commands`, {
    method: 'PUT',
    headers: {
      Authorization: `Bot ${app.botToken}`,
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (https://neocomdesk.com, 1)',
    },
    body: JSON.stringify(DISCORD_COMMANDS),
  });
  console.log(`${app.id}: ${res.status}`);
  if (!res.ok) process.exitCode = 1;
}
