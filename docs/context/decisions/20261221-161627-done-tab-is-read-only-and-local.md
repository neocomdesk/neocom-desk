# Scope decisions — Done tab is read only and local

_Recorded 2026-12-21._

- **Done lists dismissed alerts, read only, from this device's Notification Feed.** Restoring
  would need a sync merge rule that can undo `dismissedAt`, so it is not offered.
- A phone reaches it through the bell, which the Overview header always shows.
