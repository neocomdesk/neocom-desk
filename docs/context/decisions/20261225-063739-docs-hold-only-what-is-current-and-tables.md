# Scope decisions — docs hold only what is current and tables are not padded

_Recorded 2026-12-25. Request from Shawn: the docs need cleanup._

- **Finished plans, audits, research notes on other tools and review snapshots are deleted.** They described work that has shipped or the app as it was months ago, and nothing current linked to them. Git history keeps them. Research that an ADR, a feature doc or a decision still cites stays (`docs/research/`).
- **A plan, audit or review note belongs in its issue or PR.** What still matters after it ships goes in the feature doc or a file here.
- **The large tables are written without padding.** Prettier lined up every column to its widest cell, so three quarters of `ARCHITECTURE.md` and `SHARED-CODE.md` was spaces that every agent had to read, and one long cell rewrote the whole table. `.prettierrc` sets `proseWrap: never` for the files with such tables, which is the only way Prettier leaves a wide table unpadded. A paragraph in those files is one line.
- **Scope decisions are not pruned.** They are searched, never read whole, and code and docs cite them by name.
