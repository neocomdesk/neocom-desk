# Scope decisions — Calendar shows Shared Pops (issue #6224)

_Recorded 2026-11-15 · issue #6224._

- **Sharing corporation is not the Corporation events filter.** A Shared Pop carries its corporation as `sharedBy`, not `corporation`, so "Hide corporation events" never hides it. Its own submenu ("Shared moon pops by") offers All and each sharing corporation, and only with two or more: with one, All is the only choice and the Moon pops row already hides them, so there is no Hide entry either.
- **The fetch is held five minutes** (`calendarSharedPopsRead.ts`); Refresh within that window reuses it. A failed read leaves the shared rows off and silent (no "Unavailable" row), like the opt-in corp kinds.
- **The start link names the refinery and payee by ID** (the payee's name comes from ESI on the Survey page) and carries no notes: the notes show in the detail instead.
