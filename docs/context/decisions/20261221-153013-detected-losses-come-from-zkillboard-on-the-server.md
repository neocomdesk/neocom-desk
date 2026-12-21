# Scope decisions — Detected losses come from zKillboard on the server and from a member's app at idle

_Recorded 2026-12-21._

- **A Detected Loss is recorded by the server from zKillboard's public corporation losses, on the existing 15-minute Discord run, for every corporation with the bot installed, whether or not a kills channel is set.** It needs no token and no new ESI scope, so it works with nobody logged in. A corporation without the bot gets only the second source. The run reads at most 8 uncached killmails per corporation per run and remembers the newest killmail id it found older than 30 days, so a repeat run reads almost nothing.
- **A member's app also reports its own recent losses, once per 6 hours, 45 seconds after boot and in an idle slot, only when the corporation has SRP on and the killmails Permission is granted.** The client sends only killmail id and hash pairs (20 at most). The server re-reads every killmail from ESI and keeps one only when the victim is the verified caller, in the caller's corporation and inside 30 days. Pilot, ship, system and value are never taken from the client.
- **Both sources write one document per killmail and post to Discord with the one existing loss key, so a loss is stored and posted once whichever source sees it first.** A loss found at login posts then, if the corporation has the kills channel on.
- **A Detected Loss is not an SRP Claim.** It is a review list for officers; a pilot still files the claim. Officers read it, nothing writes it from a client, and it expires 30 days after the loss.
- **Ruled out for now:** reading corporation killmails with a new scope on the corp grant, and acting on `KillReportVictim` notifications. Both are open follow-ups.
