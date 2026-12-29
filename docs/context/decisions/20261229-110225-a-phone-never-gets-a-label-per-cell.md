# Scope decisions — A phone never gets a label per cell table

_Recorded 2026-12-29._

- **A phone never gets a label per cell.** Neither the stacked "label value" pairs nor small labels on each block of a card: the eye cannot compare a figure across rows, and the labels take the room the figures need. A list compared across columns is a table with the name column pinned and each label once in the header. The rule is in `docs/DESIGN.md` §4a and `phoneTableAudit.test.ts` fails a new table that would stack into labels.

- **Characters on a phone:** the name column is pinned, names wrap to three lines there, and chips (Jobs, Status, All) pick which of the chosen columns sit beside it. All scrolls sideways; arrow buttons say so. Cards still wrap names in full (issue #7727).

- **Supersedes the 2026-12-22 ruling that a phone never gets a sideways table** (issue #7727). Its concern was a squeezed pinned column making alts look alike; wrapped names answer that.

- Research: UXmatters, [Designing Mobile Tables](https://www.uxmatters.com/mt/archives/2020/07/designing-mobile-tables.php), says label/value responsive tables lose the table, and prefers fitting fewer columns over sideways scrolling. NN/g, [Mobile Tables](https://www.nngroup.com/articles/mobile-tables/), says lock the header and label column, signpost sideways scroll and let people pick columns. Tableau, [Visual best practices](https://help.tableau.com/current/blueprint/en-us/bp_visual_best_practices.htm), says keep the base neutral and save colour for what needs attention.
