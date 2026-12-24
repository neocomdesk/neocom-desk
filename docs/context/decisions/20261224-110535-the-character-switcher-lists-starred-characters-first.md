# Scope decisions — The character switcher lists starred Characters first (issue #7852)

_Recorded 2026-12-24 · issue #7852._

- **The shell character switcher lists starred Characters first, on desktop and in the phone More sheet.** Amends the last bullet of `20260907-092320`, which left this as a separate change. Both halves keep the date-added order, and Enter in the search picks the first match in that order.
- **No star mark, divider or heading in the switcher.** Only the order changes. The star is set and shown on the Characters page.
- **The sort is in the switcher, not in `useCharacterPermissionCounts`.** The permission strip in Settings reads the same hook and must not reorder.
- **The command palette does not read stars.** Its search ranks matches by name, so a star would have no effect.
