# Scope decisions — Discord DM alerts link a Character without a server (issue #8049)

_Recorded 2027-01-01 · issue #8049._

- **DM alerts reuse the push pipeline through one registration per Character** with a `discord:` token, so there is one schedule, one quiet-hours rule and one dedupe. No browser push token is needed.
- **DM choices live with the link, off by default**, not as a third column in the Notifications grid: they are per Character and server-held.
- **Only what the server can time or watch is offered.** EVE in-game notification types and app-open-only alerts are out.
- **Price zone DMs upload Quickbar type ids only**, never owned items.
