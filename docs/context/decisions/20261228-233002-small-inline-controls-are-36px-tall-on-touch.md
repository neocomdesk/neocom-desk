# Scope decisions — Small inline controls are 36px tall on touch

_Recorded 2026-12-28._

- **`InfoTooltip`, a Character card's name button and the Market item scope's jumps link get a 36px-tall hit area on touch.** The box, glyph and layout do not change, and the width stays as drawn: a wider "?" would steal taps from a `Select` a `gap-1` away. The first two use `gripHitAreaClassName`; the jumps link uses `hitAreaBelowClassName`, because the station name's own tooltip target sits just above it. Rules out a 44px target, the overhang on a jumps link in a table cell, and growing the Assets location row's jumps link, which is already 29px and would take taps from the row's name.
