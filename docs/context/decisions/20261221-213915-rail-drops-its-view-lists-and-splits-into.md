# Scope decisions — Rail drops its view lists and splits into Pilot and Corp sides

_Recorded 2026-12-21._

- **The rail lists pages only.** The expanding view lists are gone: every page with views already
  carries them in its own tabs, sub-nav or header, and Go to reaches them directly. Supersedes the
  view lists in `20261002-145653-rail-opens-the-current-page-icons-hiding-and`.
- **A Pilot / Corp switch sits above the pages when a Corp page is on the rail.** Each side lists only
  its own pages, so no nesting is added. It follows the page you are on; Settings, Characters and
  Alerts leave it where it was. Switching swaps the list and does not navigate, so peeking at the
  other side never loses your place. The side you are not on carries the accent dot when one of its
  pages needs attention. Supersedes the group placement in
  `20261021-160721-corporation-becomes-a-rail-group-of-its-own`; the pages themselves are unchanged.
- **Customize hides and colors pages on whichever side is showing.** Hiding a single view is gone with
  the lists it hid them from; stored view entries are left alone and nothing reads them on the rail.
  Hiding every Corp page removes the switch, and Customize shows it again.
- **The phone's More sheet is unchanged.** It already lists pages only, grouped under headings.
