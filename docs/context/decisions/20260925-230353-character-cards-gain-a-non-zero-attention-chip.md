# Scope decisions — Character cards gain a non-zero attention chip (issue #1793)

_Recorded 2026-09-25 · issue #1793._

- **Characters cards gain one extra warning-tone chip, shown only when non-zero: "Alerts N", reusing `useAlertCountsByCharacter`.** Extends the card/table split from decision `20260909-130638` and `characterColumns.ts`'s `DEFAULT_VISIBLE_CHARACTER_COLUMNS` doc comment ("the 'needs my attention' signals, not the identity/economy stats the card view … already cover"): a healthy pilot's card stays pixel-identical to before, so the chip doesn't turn the card view into a second copy of the table, only a narrow escape hatch for "something needs you."
