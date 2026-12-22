# Scope decisions — Discord officer feed posting: at-most-once per event, kill feed in dispatchProjections (issue #7636)

_Recorded 2026-12-20 · issue #7636._

- **Every officer-feed post is at-most-once.** A post claims a server-only `discordPosts/{corporationId}_{key}` doc (create fails if it exists) before sending, so a retry or two instances never double-post. A transient Discord failure deletes the claim so the next run retries; a crash between claim and send loses that one post rather than risking a duplicate. Records older than 30 days are purged by `dailyHousekeeping`.
- **A corp application is keyed by corporation and applicant (one post per applicant per 30 days, the post-record retention).** Officers each receive their own CorpAppNewMsg with a different notification id, so the id cannot dedupe. Only the Character ids are read from the notification text; `applicationText` and any Vetting Flag or report content are never read or posted (ADR 0035).
- **Applications ride the existing alerts poller, so only officers whose Alerts Grant is polled (a device wants some EVE notification type) trigger the post.** No new grant or poll was added.
- **The kill and loss feed runs inside `dispatchProjections` (every 15 minutes), not a new scheduled export.** It reads zKillboard `corporationID/{id}` for each Install with a kills channel, one corporation per 1.1 s, at most 25 corporations and 5 posts per corporation per run. The first read only records a baseline in `discordKillFeed/{corporationId}`, so connecting a channel never floods it with history. A loss is a killmail whose victim is in the corporation; only losses carry the File SRP link.
- **A Discord 403 or 404 on a channel is logged and counted** in `discordFeedStats/{corporationId}`, never thrown, and the post is not retried. Every post sends `allowed_mentions: {parse: []}`.

_The kill and loss feed now posts losses only, see `20261221-120746-the-discord-kill-feed-posts-only-the-corporations.md`._
