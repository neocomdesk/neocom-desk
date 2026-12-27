# Scope decisions — Industry sub-builds

_Recorded 2026-09-04._

- **The sub-job is sized in runs, against what is still needed.** A recipe's
  output per run is what makes this worth computing — 150 seals at three a run
  is 50 runs, not 150 — and the count is derived from the material's remaining
  quantity, so units the plan already records as owned are never re-manufactured.
  Where the output does not divide evenly the overshoot is shown rather than
  hidden; 76 seals is 26 runs and two spare.

- **Each sub-job rounds its own materials before anything is merged.** EVE
  rounds material use once per job, so two jobs that each want 4.5 units of the
  same input cost five and five, not nine. `mergeSubBuildMaterials` therefore
  sums quantities the jobs have already rounded and must never re-derive them
  from a combined run count. This is the reason the feature is a tested engine
  module rather than a view that reshapes rows.

- **A recipe input is listed once, not once per parent.** Three components of a
  battleship that each consume the same reinforced fibre are one order, so the
  inputs merge by type across every expanded row, and an input the plan already
  buys directly simply gains the extra units on its existing row rather than
  starting an indented one. The expanded material keeps its own row instead of
  vanishing — it is still being acquired, and a row that disappeared on click
  would leave nothing to click again to undo it.

- **Known limits, accepted for a first cut.** The quote assumes the player can
  actually install the job: it does not check that a blueprint copy is owned,
  and a BPC's finite run count may be smaller than the runs suggested. Sub-job
  duration is quoted at TE 0, matching `makeOrBuy`'s existing manufacturing
  quote, because the recipe lookup carries the owned copy's ME but not its TE.
