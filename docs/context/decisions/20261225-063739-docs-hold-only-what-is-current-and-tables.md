# Scope decisions — docs hold only what is current and tables are not padded

_Recorded 2026-12-25. Request from Shawn: the docs need cleanup._

- **Finished plans, audits, research notes on other tools and review snapshots are deleted.** They described work that has shipped or the app as it was months ago, and what they still had to say was moved to the doc or decision that needs it. Older decisions, ledgers and test names may still name one; read it in git history. Research that a feature doc or an ADR relies on stays in `docs/research/`.
- **A plan, audit or review note belongs in its issue or PR.** What still matters after it ships goes in the feature doc or a file here.
- **The large tables are written without padding.** Prettier lined up every column to its widest cell, so three quarters of `ARCHITECTURE.md` and `SHARED-CODE.md` was spaces that every agent had to read, and one long cell rewrote the whole table. `.prettierrc` sets `proseWrap: never` for the files with such tables, which is the only way Prettier leaves a wide table unpadded. A paragraph in those files is one line.
- **A decision that no longer holds is deleted, not kept as history.** On this day about 320 decisions that a newer one had replaced in whole or in part were deleted or cut down to what still holds: a search that turned up the old one read as the rule. Git history keeps the rest. From here on the PR that changes a rule removes the old wording (`docs/context/decisions/README.md`).
