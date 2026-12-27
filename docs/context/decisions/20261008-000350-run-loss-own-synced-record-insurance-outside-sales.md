# Scope decisions — Run Loss: own synced record (issue #2851)

_Recorded 2026-10-08 · issue #2851. A loss carries no insurance (`20261125-221438`)._

- **A Run Loss is its own record (`productionLosses`), several per run, synced like a sale link.** A loss is not a sale link with a zero price: sale-link revenue is taxed and counts toward Units sold, a loss is neither. One document per loss keeps two devices' edits independent and lets "Remove loss" tombstone exactly one.
- **Realized profit keeps charging the whole run cost.** A loss does not change that rule. It writes the lost units off Unsold cost and Open inventory value.
- **The Records chart keeps its existing dating rule:** a run's profit lands on the run's `loggedAt` day, same as sales, since sales are not dated separately there.
- **No row right-click menu** was added: the Sold… dropdown already carries the action (DESIGN.md §6c restraint).
