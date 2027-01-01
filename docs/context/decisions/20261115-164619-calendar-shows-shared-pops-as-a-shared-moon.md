# Scope decisions — Calendar shows Shared Pops as a Shared moon pop kind (issue #6224)

_Recorded 2026-11-15 · issue #6224._

- **The corp moon chunk row that hides a Shared Pop opens that pop's detail**, when one covers the same Extraction (same refinery, the row's instant between the pop's start and expiry). Otherwise a pilot with corp access, usually an officer, would lose the ore, notes and start link that members get.

- **Sharing corporation is not the Corporation events filter.** A Shared Pop carries its corporation as `sharedBy`, not `corporation`, so "Hide corporation events" never hides it. Its own submenu ("Shared moon pops by") offers All and each sharing corporation, and only with two or more: with one, All is the only choice and the kind row already hides them all, so there is no Hide entry either.
- **The fetch is held five minutes** (`calendarSharedPopsRead.ts`); Refresh within that window reuses it. A failed read leaves the kind unreadable and silent (no "Unavailable" row), like the opt-in corp kinds.
- **The start link names the refinery and payee by ID** (the payee's name comes from ESI on the Survey page) and carries no notes: the notes show in the detail instead.
