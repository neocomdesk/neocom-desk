# Scope decisions — Dismiss all clears the delivered-not-logged count, with no age cut-off

_Recorded 2026-12-23._

- **The pilot clears the "N delivered, not logged" count with one Dismiss all in History; the app never ages a job out of it.** A pilot who does not log production saw the count only grow, and dismissing was one row at a time. A cut-off would drop jobs a pilot still means to log, without telling them. New deliveries after a Dismiss all count again.
- **Dismiss all covers the Characters in the current filter only, and its Undo restores exactly the jobs it dismissed.** The count beside it is for the same Characters. Jobs dismissed earlier stay dismissed. Dismissals stay device-local (decision `20261008-063447`).
- **The count in the Jobs header is a button that opens History.** It uses the underlined-figure cue in its own amber. The rest of the header still folds the panel.
