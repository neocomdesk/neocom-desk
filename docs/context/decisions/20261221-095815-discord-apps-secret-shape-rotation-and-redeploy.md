# Scope decisions — Discord apps secret: shape, rotation and redeploy

_Recorded 2026-12-21._

- **`DISCORD_APPS` is a JSON list with one object per Discord application: `id`, `publicKey` (64 hex characters), `botToken` and `appUrl`.** Dev and production share one functions deployment, so both applications sit in the one list. `parseDiscordApps` drops any entry whose `publicKey` or `botToken` is not a string, so a truncated secret leaves the bot with no usable application and logs a warning.
- **A new secret version reaches a function only when that function is deployed again.** The functions that bind it are `discordInteractions`, `dispatchProjections`, `pollEveNotifications`, `fleetCall`, `corpTaxBookCall` and `mintFirebaseToken`; all six are deployed together after any change to the secret.
- **A bot token is rotated with Reset Token on the application's Bot page.** The old token stops working at once. The public key is read from General Information and needs no reset.
- **Slash commands are registered again with `scripts/register-discord-commands.mjs` only when the command definitions change, not when the secret does.** The script needs `functions/lib` built, and the JSON is piped in from a mode-600 file that is shredded afterwards.
