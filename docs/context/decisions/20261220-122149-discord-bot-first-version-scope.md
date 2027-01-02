# Scope decisions — Discord bot: first version scope

_Recorded 2026-12-20._

- **One Discord server serves one corporation,** and may also serve one Community (#8050). Alliance mates and others are outsiders there. Alliance servers holding several corporations are out of the first version: they complicate roles, officer channels and privacy.
- **The bot manages only membership roles** (corp member, applicant, outsider), from live corporation membership, including removal. Officer roles stay manual.
- **Officer posts only link into the app.** No approve or deny in Discord, and no Vetting Flag or report row is ever posted there.
- **Linking starts from a pinned button, not a join prompt.** Reacting to a join needs an always-on connection, which the on-demand backend does not have.
- **An outsider who links gets a Vetting invite** when the installer has turned that on. The application itself is still made in game.
- **A Late notice also goes as a Discord DM**, under the same cooldown, with EVE mail alone when the Miner is not linked or has DMs off. No individual debt is posted to a shared channel.
- **Fuel and structure alerts are relayed from an officer's opted-in Alerts**, deduplicated when several officers relay the same one.
- **Setup needs both a Discord server admin and a Director of the corporation.**
- **Build order:** link and roles; officer feed (applications, SRP, structures); moon pop and Fleet Op posts; tax DMs; then commands and a weekly officer digest.
- **Any proven Character in the corporation keeps the corp member role;** the display name is the linked Character's (see 20261220-222535). Linking alts is optional.
- **Leaving the corporation swaps the role within about an hour** and tells the officer channel. The bot never kicks anyone.
- **The role for linked outsiders is "Public",** mapped to whatever role the server uses. "Visitor" and "Guest" already mean other things in the glossary.
- **Corp officers see which Discord account is which pilot; a pilot can unlink at any time,** losing the corp role. Officers never see alts the pilot has not shared with the corporation.
- **Also in scope:** a kill and loss feed with "File SRP" on losses (with the officer feed), structure timer reminders (with structure alerts) and Fleet Op participation (in the weekly digest). Later: unfractured-moon nudge, bills, votes and war posts, `/doctrine`, `/buyback`.
- **Linked outsiders who have mined at the corporation's refineries get "Guest Miner"; other linked outsiders get "Public".** The role changes by itself once their mining shows in the Corp Tax Book, so a channel can be open to guest miners alone.
- **Posting moon pops to Discord is its own opt-in,** separate from Pop Sharing. Ore contents are off by default and ISK is never shown. Setup says that anyone who can see the channel sees the schedule.
- **A Fleet Op with a corporation or alliance audience posts automatically,** and its creator can skip the post. A private op never posts. RSVP buttons come with the commands stage.
- **A pilot can turn off each kind of DM,** tax reminders included. The Late notice still goes by EVE mail.
- **Channels and features are configured in the app.** The bot offers only the install link and the Link button.
- **One hosted bot serves every corporation.** Self-hosting is not supported.
- **A server is connected with a code, not a Discord login.** A Director starts it in the app (the app shows a code for 15 minutes), adds the bot, and a server manager runs `/neocomdesk connect` with the code. Discord signs that command, so it proves the server and that the caller has Manage Server. One corporation per server and one server per corporation.
- **Bot commands are registered by `scripts/register-discord-commands.mjs`,** fed the `DISCORD_APPS` secret on stdin, whenever the command definitions change.

_See also "Moon pop Discord posts include the ore's ISK value" (2026-12-21): with `popOre` on, a pop post shows an estimated ISK value._

_The kill and loss feed now posts losses only, see `20261221-120746-the-discord-kill-feed-posts-only-the-corporations.md`._
