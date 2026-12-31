# Scope decisions — Overview phone header: one line for the name

_Recorded 2026-11-25._

- **Below `md` the Overview's name takes the full row beside the portrait, and wraps instead of truncating.** Where the bell, ⋮, Next, scope picker and affiliations sit: `20261128-070711`. From `md` the header is unchanged.
- **Customize and the data age share one ⋮ menu on a phone.** The ⋮ holds Customize and "Refresh all widgets", the latter carrying the age ("2m ago") as its dim end text. The tab row now holds only the tabs: the data age chip clipped "Employment" there. This follows `20260905-132443`, which already took the data age out of phone headers. The per-widget breakdown table stays on the `md`+ chip; a phone has the age and Refresh all in the menu. The ⋮ needs two real actions (§6c), so while the edit bar owns Done, or before any read has landed, the single Customize button stays inline instead.
- **Next is a borderless row on a phone**: countdown first, then the note, a trailing GoTo chevron, the whole row the link. The remembered-shape store (`overview.nextShape.*`) is gone with it.
- **The portrait does not open the scope picker.** The Overview's picker sets every widget's scope (a Character or All characters); a switch happens only by picking a name in it, so a tappable portrait would promise something it does not do. The picker keeps its avatar-stack trigger.
