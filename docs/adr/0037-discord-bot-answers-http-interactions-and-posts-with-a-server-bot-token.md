# 0037 — The Discord bot answers HTTP interactions and posts with a server-held bot token

## Status

Accepted (2026-12-20). Scope: `docs/context/decisions/20261220-122149-discord-bot-first-version-scope.md`. Builds on ADR 0001 and ADR 0033, and on ADR 0027's server-pushed events.

## Context

A corporation wants Discord to carry what the app already knows: new applicants, SRP claims, structure alerts, moon pops, Fleet Ops and tax reminders, and to show who in the server is a corp member. The backend is Cloud Functions only: callables, scheduled jobs, Firestore triggers and a few HTTP functions. There is no long-lived process.

Discord's two ways to hear from a server are an always-on Gateway connection, and HTTP interactions (slash commands, buttons, modals) POSTed to a URL we publish. Only the Gateway reports a member joining. Both let us post, DM, rename and assign roles through the REST API with a bot token.

## Decision

- **HTTP interactions only; no Gateway connection.** One `onRequest` function, `discordInteractions`, behind `https://api.neocomdesk.com/discord` (the Worker already in front of `/short`, which passes the body and Discord's signature headers through untouched and does not rate-limit that path). It checks Discord's Ed25519 signature with `node:crypto` before reading anything. The cost: the bot cannot greet a joiner. Linking starts from a pinned button, and corp membership is re-read on a schedule, not on an event.
- **One hosted bot for every corporation.** Dev and production use two Discord applications, because they share one Firebase project, as they share one EVE app pair. One URL serves both: the request's application id picks the key to check against.
- **Everything the bot does after the first reply goes out over REST under a bot token that only the backend holds** (`functions/.env`). A reply that may take long is deferred first, since Discord wants an answer within 3 seconds.
- **A Discord Link stores the Discord user id, the Character, and the server it was made in. It stores no Discord sign-in.** The Link button replies with a short-lived signed address carrying the Discord user id, the server and the Discord name. The pilot signs in with EVE in the app, which shows "Link <Discord name> in <server> to <Character>?" and writes the Link through a callable. Nothing here needs a Discord OAuth grant.
- **A Discord Install is written by a callable that checks the caller is a Director of the corporation and a Discord server manager.** Channels and features are set in the app. The new function is an allowlisted export in `functions/src/deployedFunctions.test.ts`. Every other action is a router action.
- **Officer posts carry only a summary and a link into the app.** Vetting Flags and report rows are never posted: ADR 0035 deletes them 30 or 90 days after the decision, and a Discord message would outlive that.
- **The bot renames a member only when its role outranks theirs.** Names over 32 characters are cut. A member it cannot rename keeps the Link and gets a note in the officer channel.
- **DMs are opt-out per kind and always have a fallback.** A DM that fails (closed DMs) is not retried. The Late notice's EVE mail is the fallback. DMs to many people are spaced out because Discord may block a bot that opens many at once.

## Consequences

- A new `discordInteractions` export means a hand-deployed function and a Worker change.
- Membership roles lag a leave by up to the schedule's period.
- A forwarded link could ask a pilot to link someone else's Discord account. The confirmation line is the guard, and the corp role still needs the Character to be in the corporation.
- Whether Discord lets the bot rename a server's owner is undocumented; the first build tests it.
