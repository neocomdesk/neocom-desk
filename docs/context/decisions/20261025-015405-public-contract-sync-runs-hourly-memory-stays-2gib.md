# Scope decisions — Public contract sync runs hourly (issue #5066)

_Recorded 2026-10-25 · issue #5066._

- **`syncPublicContractOffers` runs every 60 minutes, not 30.** It was about 70% of billable function time. The client's snapshot stale window (`SNAPSHOT_PUBLISH_INTERVAL_MS`) is now 60 minutes to match. A published snapshot can now be up to about 90 minutes behind EVE Ref.
