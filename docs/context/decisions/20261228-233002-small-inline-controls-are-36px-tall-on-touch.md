# Scope decisions — Small inline controls are 36px tall on touch

_Recorded 2026-12-28._

- **Named call sites add a 36px-tall hit area on touch: the "?" on Order slots, EverMarks, Active fit and `DataTable` headers, and the Market item scope's jumps link.** The box, glyph and layout do not change, and the width stays as drawn. It is opt-in because a default on `InfoTooltip` would cover the input under a labelled "?" and overlap stacked ledger rows. Rules out a 44px target, growing the Assets location row's jumps link (29px already, and it would take the row name's taps), and growing the Character card's name button (the whole card already selects).
