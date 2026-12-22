# Scope decisions — Closed-app test push is one signed-in action per device

_Recorded 2026-12-21._

- **`sendTestPush` is an action of the alerts router, needs sign-in, and sends fixed data only
  to the token stored for a device that lists the caller's Character**, once a minute.
- **The row shows only after `registerDevice` answers `testPush: true`**, because Cloud
  Functions are deployed by hand and lag the client.
