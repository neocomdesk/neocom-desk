import { DISCORD_PATH, handleDiscordRequest } from './discordProxy.mjs';
import { handleRequest } from './shortLinkProxy.mjs';

export default {
  fetch: (request, env) =>
    new URL(request.url).pathname === DISCORD_PATH
      ? handleDiscordRequest(request)
      : handleRequest(request, env),
};
