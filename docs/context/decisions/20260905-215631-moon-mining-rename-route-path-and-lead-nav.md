# Scope decisions — Moon Mining: lead nav with Progression (issue #523)

_Recorded 2026-09-05 · issue #523._

- **Moon Mining moved out of the desktop rail's Economy group and into
  Progression, directly after Industry** (`Layout.tsx`): direct user
  feedback ("let's move moon mining right after industry"). The mobile
  "More" sheet's own order is unchanged — Industry isn't a sheet item (it's
  a primary bottom tab), so there's no equivalent anchor to move Moon Mining
  relative to there, and the sheet remains the only mobile entry point to
  this route.
