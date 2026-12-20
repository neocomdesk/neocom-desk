# Scope decisions — Discord Link: signed address, role facts and where the Vetting invite shows (issue #7634)

_Recorded 2026-12-20 · issue #7634._

- **The Link button's address is `/discord/link/<token>`: a base64url payload (application, server, Discord user id, Discord name, server name, expiry) and an HMAC-SHA256 over it, live for 15 minutes.** The key is an HKDF subkey (`discord-link-v1`) of `ALERTS_TOKEN_KEY`, so no new secret is needed; `discordInteractions` now binds that secret too. Nothing is stored for an unused link.
- **Each Discord application names its own app address (`appUrl` in its `DISCORD_APPS` entry); without one it is `https://neocomdesk.com`.** Dev and production share one functions deployment, so `APP_URL` cannot send the dev bot's pilots to `dev.neocomdesk.com`.
- **A Discord Link is one doc, `discordLinks/{server}:{Discord user}`, holding the server, the Discord user id, the linked Character, the role given and when.** No Discord name, sign-in or alt is stored. Server-only; removing the Install deletes its Links.
- **The role reads only Self-proven links (the Player's global layer), never an Officer claim.** Corp member when any of them is in the corporation by public affiliation; else Guest Miner when any has a `corpTaxBookBilledBy` entry for the corporation's book; else Public. Officers see only the linked Character, never which alt earned the role.
- **The bot adds the chosen mapped role and removes the other two, one role at a time.** It never replaces the member's role list, so officer roles are untouched. Unlink removes all three and leaves the nickname.
- **The Vetting invite shows on the app's confirmation result, not as a Discord message.** The link is confirmed minutes later in the app, where the interaction token is long gone. One invite labelled "Discord" is made per corporation (creator: the Install's Director) and reused, so its use count shows how many applied from Discord. With vetting off, or invites full on an invite-only corporation, no invite is offered.
- **An officer posts the button with `/neocomdesk post-link-button` (Manage Server) and pins it by hand.**
- **Only a 403 from Discord earns an officer-channel note ("move my role above theirs").** Any other failure (member gone, rate limit, Discord down) keeps the Link, is logged, and tells the pilot on the result page. The Link is written in a transaction that rechecks the server is still connected to the same corporation.
- **The role is set when the Link is made; keeping it current as membership changes is #7635's scheduled job.**
