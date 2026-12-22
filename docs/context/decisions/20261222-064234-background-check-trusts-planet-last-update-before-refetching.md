# Scope decisions — Background check trusts planet last_update before refetching colony detail (issue #7725)

_Recorded 2026-12-22 · issue #7725._

- **The background check skips a colony detail read only when the planet list is less than 10 minutes old and was not a failed-read fallback, and the cached detail's ESI `Expires` time is at least 20 minutes after `last_update`, for at most 24 hours.** ESI says colony data is only recalculated when the colony is viewed in the game client. Both times come from the ESI server, so a wrong client clock cannot hide a change. A failed or old list read keeps the 10 minute window. Only the poller does this; pages are unchanged. The poller waits up to 3 seconds for the list.
