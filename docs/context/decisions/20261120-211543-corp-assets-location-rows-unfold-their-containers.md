# Scope decisions — Corp assets location rows unfold their containers

_Recorded 2026-11-20._

- **By location, a row unfolds what it holds, nested by container.** Corps sort a
  division into containers (and ships), and a flat list hid that. Each location row (division,
  Corp deliveries, other place) opens a nested list on a row click (`20261121-111052`): containers first, each opening to its contents, then loose stacks, by value.
  The by-item view is one row-menu step away, so the ledger
  (`20261021-163150-corp-assets-is-an-inventory-ledger-not-a.md`) stays the page's frame; this
  is a peek, not a return to the division-first drill-down tree. Under a search, a container
  that does not match still shows when something inside it does (`buildContentsTree`).
