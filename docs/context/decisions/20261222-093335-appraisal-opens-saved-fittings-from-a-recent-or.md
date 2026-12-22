# Scope decisions — Appraisal opens saved Fittings from a Recent or Fittings menu (issue #4550)

_Recorded 2026-12-22 · issue #4550._

- **One Recent/Fittings menu in the input card's title row loads either a recent appraisal or a saved Fitting; there is no separate list-source select.** Picking a Fitting opens the Fittings view, and picking a recent appraisal or Clear returns to Paste. This rules out a second control that switches views.
- **From the Paste view, picking a Fitting that is already in the list reopens it without adding a hull.** Inside the Fittings view, each pick adds one.
- **The menu lists saved Fittings only.** In-game, shared and doctrine Fittings are left out.
- **This supersedes the source select in the card title in [20261020-163024-appraisal-gets-a-from-my-fittings-source-not.md](./20261020-163024-appraisal-gets-a-from-my-fittings-source-not.md).**
