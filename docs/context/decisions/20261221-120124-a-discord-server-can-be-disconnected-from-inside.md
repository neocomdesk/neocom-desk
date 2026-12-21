# Scope decisions — A Discord server can be disconnected from inside Discord

_Recorded 2026-12-21._

- **`/neocomdesk disconnect` needs Manage Server only, not a Director of the connected corporation.** Whoever manages the server can already remove the bot, and a connection to a corporation with no reachable Director would otherwise hold the server for good.
- **It takes a second press on a Disconnect button.** Disconnecting unlinks every member. Roles the bot already gave stay.
- **The same button comes with the "already connected" answer to `connect`,** so it works before the commands are registered again.
- **The bot stays in the server,** so it can be connected again at once. Disconnect in Settings still makes it leave.
- **It works whichever bot application made the connection.** Dev and production share their data.
