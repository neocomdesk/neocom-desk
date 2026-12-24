# Scope decisions — Skill plan card shows how much is trained as a percent and a thin bar

_Recorded 2026-12-23._

- **A thin bar and a figure, not a ring.** The Training now card on the same page already shows progress as a bar with its percent, the 20rem rail has no room for a ring beside a long plan name, and a ring would outweigh the time left and finish date. Extends the card in `20261014-082132-skills-plans-page-current-plan-card-training-now.md`.
- **The percent is the plan editor's Trained figure.** Both read `planProgress` (trained SP over all SP the plan asks for, lower levels and prerequisites included), so the card and the editor it links to never disagree. A plan can therefore start above 0%, and the figure drops when skills are added or trained entries are removed.
- **Nothing left to train shows no percent.** The card already says so in words.
- **Phone shows the figure only.** The plan is one line there, so the percent sits before the finish date with no bar.
