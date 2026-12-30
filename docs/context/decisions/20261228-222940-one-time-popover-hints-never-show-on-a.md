# Scope decisions — one-time popover hints never show on a phone

_Recorded 2026-12-28._

- **`useOneTimeHint` is off below `sm`, so neither the column picker's tip nor
  the row menu's shows on a phone.** At 390px the popover has no free space: it
  covers the rows until dismissed. The Columns button is already in view, and
  touch and hold is still taught by the dim line in the ⋮ menu. Both pickers and
  rows share the one gate, so hiding only the column tip would have let the row
  tip take its place over the same rows.
- **A phone visit does not count as seeing the hint.** It still shows once on a
  wider screen.
