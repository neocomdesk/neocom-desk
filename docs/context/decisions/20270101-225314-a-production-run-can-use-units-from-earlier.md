# Scope decisions — A production run can use units from earlier runs

_Recorded 2027-01-01._

- **The later run records what it used.** `usedRuns` on the Production Run that consumed the units holds the source run, quantity and cost at logging time. The source run's remaining units and cost are derived from it, so deleting the later run gives them back. No separate collection.
- **Cost moves, it is not copied.** The later run's material cost swaps the plan's charge for those units with the source run's cost, and the source run no longer carries that cost in realized or unsold figures.
- **Per material, oldest run first.** Materials start ticked and the pilot can untick one; there is no per-run picker. Only the plan's direct materials are offered, and only when logging, not when editing a run.
- **Deleting a source run keeps the later run's cost.** It was paid.
- **Older app versions drop `usedRuns`.** Sync whitelists run fields, so editing such a run on a version without this feature gives the source run its units back while the later run keeps the cost. Accepted until every version in use has the field.
