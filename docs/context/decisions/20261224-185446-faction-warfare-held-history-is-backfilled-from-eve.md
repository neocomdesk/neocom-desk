# Scope decisions — Faction warfare held history is backfilled from EVE Ref

_Recorded 2026-12-24._

- **Past days of systems held come from EVE Ref.** Its `faction-warfare-systems` archive holds ESI's own `/fw/systems` answers back to December 2022, so the counts mean the same as ours. This replaces "History starts at the first run" in `20261224-160059-faction-warfare-tab-and-its-snapshot-job.md` for the chart; the 24 h column still builds up from our own saves.
- **A day we saved ourselves is never replaced.** EVE Ref keeps one snapshot a day in 2026, taken around 11:20 UTC; ours is the last of the day.
- **Thirty days are filled, the span the chart shows.** The archive goes further back, but nothing on the page uses it.
- **A day the archive lacks stays a gap.** 18 December 2026 is not there. The chart breaks its line at a missing day; nothing is interpolated.
- **It is run by hand, not on a schedule.** Our own job saves every day from now on, so the archive is only needed once, or to repair an outage.
