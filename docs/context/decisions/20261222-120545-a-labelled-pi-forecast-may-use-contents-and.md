# Scope decisions — A labelled PI forecast may use contents and last_cycle_start (issue #7749)

_Recorded 2026-12-22 · issue #7749._

- **The PI Colonies forecast may run forward from `contents` and `last_cycle_start`.** It supersedes ADR 0005, ADR 0011 and decision `20261109-155448` for this labelled forecast only. Those rules stop old stock being read as current; a forward run from a timestamped snapshot, labelled with its age and "only if nothing was moved", is a different claim. Every other surface still follows them. Approved by the owner on 2026-12-22.
- **No forecast over a guess.** Older than 14 days, a missing route, or an extractor with no baseline means no forecast, and the capacity-over-flow figure stays. With a forecast it replaces that figure.
