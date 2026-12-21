# Scope decisions — Snooze hides only the listed alerts, for an hour or until 09:00

_Recorded 2026-12-21._

- **Snooze is on every row that is not danger, and remembers alert ids, not the type.** A
  later alert of the same type (another Character) still shows.
- **"Until tomorrow" is 09:00 local.** It never delays or repeats a push.
- The store keeps its old key, `notifications.snoozedGroups`; old group keys expire on their own.
