# Scope decisions — Character picker names the active Character and lists starred ones

_Recorded 2026-12-31._

- **The Character picker names the active Character instead of saying "This character".** Requested by Shawn.
- **Each other starred Character is an option of its own.** Picking one switches the active Character app-wide, then reads it. The pick is never stored as a filter value, which stays `'current'` or `'all'`.
- **The Settings default field keeps "This character" and lists no names.** There the value means whichever Character is active.
- **A pick on a Mixed page only switches the Character.** It does not rewrite each widget's scope.
