# Scope decisions — Background check trusts planet last_update before refetching colony detail (issue #7725)

_Recorded 2026-12-22 · issue #7725._

- **The background check skips a colony detail read while the planet list's `last_update` is at least 20 minutes older than the cached detail, for at most 24 hours.** ESI says colony data is only recalculated when the colony is viewed in the game client. The 20 minutes cover ESI's own 10 minute response cache and client clock drift. Only the poller does this; pages keep the 10 minute window. It waits for the live planet list, so a changed colony is read in the same check.
