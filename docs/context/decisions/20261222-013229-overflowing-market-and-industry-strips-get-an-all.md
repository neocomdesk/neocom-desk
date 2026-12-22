# Scope decisions — Overflowing Market and Industry strips get an All sections menu on phones and touch (issue #7691)

_Recorded 2026-12-22 · issue #7691._

- **The Market and Industry strips keep their tabs on phones, and add an "All
  sections" icon menu beside the strip while the tabs overflow** below `md` or on
  a coarse pointer. Narrows "a long strip needs no second control" in
  `20261013-122802-phones-keep-the-tab-strip-no-view-picker`: at 390px the last
  tabs were off-screen with nothing saying so. This is not the removed title-row
  picker: the strip stays and is still the main control.
- **Out of scope:** every other `Tabs` strip, and mouse desktops, which have
  chevrons.
