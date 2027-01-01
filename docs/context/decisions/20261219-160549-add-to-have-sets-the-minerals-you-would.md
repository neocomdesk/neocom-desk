# Scope decisions — Add to Have sets the minerals you would hold

_Recorded 2026-12-19._

- Own ore and Have are treated as the same minerals: the part of Have that is in unclaimed assets adds on top of what owned ore reprocesses into, the rest of Have overlaps it. Reopening Source minerals and ice therefore never counts the same ore twice.
- "Count ore minerals as Have" raises Have to that total, never lowers it, and turns on counting own ore so "Use all" keeps it: the plan option, or `countOwnedOre` on the Build Group, which "Use none" clears.
- A hand-typed amount that is not in assets is not added on top of ore, which errs towards buying too much.
