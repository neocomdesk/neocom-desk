# Scope decisions — Kill counts read every zKillboard page or say so

_Recorded 2026-12-24. Supersedes the second bullet of `20261005-125019`._

- **A page is 200 kills, not 1,000.** Probed 2026-12-24: The Forge's day was 200 kills on page 1 and
  166 on page 2; The Citadel was 197 and 139. The reader waited for a 1,000-kill page before asking for
  the next, so every busy region stopped at its latest 200 kills and the rest of the day read as quiet.
- **A page can come back a few kills short and still have a next page** (The Citadel's 197). Only a page
  under 100 ends the list. A list whose last page holds 100 to 200 costs one extra request; a quiet
  region still costs one.
- **At most five pages, read one after another** (1,000 kills), for a region and for a system. zKillboard
  publishes no figure we could find for this feed, so the limit is ours. The probe needed two or three
  pages for a busy region's day and one for its hour. Caches and concurrency 3 are unchanged.
- **A region longer than that is not used for counts.** Each system asked about is read on its own
  instead, one at a time, stopping at the first failure or when the page is left. A system that still
  does not fit in five pages shows its count as a minimum, "1,000+". After a failure, a system the region
  list did hold kills for shows those as a minimum; the rest say unavailable.
- **Gate kills use a cut-off list only when it reaches back past their 30 minutes** (lists come newest
  first), and say unknown otherwise. Linked kills are left out when the hour does not fit.
- A page that fails still fails the whole read, as before.
