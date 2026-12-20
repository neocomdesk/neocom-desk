import { readFileSync } from 'node:fs';

const apps = JSON.parse(readFileSync(0, 'utf8'));
const { DISCORD_COMMANDS } = await import('../functions/lib/discordCommands.js');
const { discordRequest } = await import('../functions/lib/discordRest.js');

for (const app of apps) {
  try {
    await discordRequest(app, 'PUT', `/applications/${app.id}/commands`, DISCORD_COMMANDS);
    console.log(`${app.id}: registered`);
  } catch (err) {
    console.log(`${app.id}: ${err.status ?? 'failed'}`);
    process.exitCode = 1;
  }
}
