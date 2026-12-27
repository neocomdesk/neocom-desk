# Scope decisions — Owned T1 copies price the Invent source when no original is visible (issue #7902)

_Recorded 2026-12-26 · issue #7902._

- **A visible T1 original always wins.** Only when none is visible (personal, or corp with Corp Assets on) do owned T1 copies price the Invent source: the copy costs nothing, and each attempt uses one run.
- **Runs on hand are compared with expected attempts**, the copies the plan needs divided by the success chance, so the count rests on the same luck as the price.
- **Short runs are still priced, with a warning, and can be picked by hand.** The automatic choice and the "Cheapest to buy" quick pick skip them, because a plan must not read as covered by runs the pilot does not have.
- **Market-Wide invents from originals only.** A handful of copy runs is not a lasting blueprint source.
- **T1 runs are not shared out inside one plan.** A sub-build of the T1 item, or a second Tech II blueprint invented from the same T1, each sees every run on hand.
