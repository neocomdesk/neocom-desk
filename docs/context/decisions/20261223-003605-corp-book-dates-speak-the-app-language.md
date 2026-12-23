# Scope decisions — Corp book dates speak the app language

_Recorded 2026-12-23._

- **Corp Moons and Mining Tax dates on screen are written in the app language.**
  `shortDate`, `dayWithYear`, `dateWithYear` and `monthLabel` in
  `moonsFormat.ts` go through `src/lib/formatDateTick.ts` in every language but
  English, year included, so Japanese reads 2025年10月18日 and not
  "10月18日 2025". A ledger day is still an EVE day
  (`20261120-201641-corp-moon-pages-times-follow-the-time-format.md`).
- **A date never ends in a full stop.** German, French and Russian short dates do
  ("18. Okt.", "18 окт. 2025 г."), and many sentences end in one, which read
  "am 1. Okt..". The last stop, and the Russian year mark, are dropped.
- **English keeps its day-month order ("18 Oct").** The helpers would follow the
  browser and print "Oct 18" in the United States, beside mails and notices
  that say "18 Oct".
- **In-game mail stays English.** `MONTHS` and `eveTimeLabel` are not localised
  (`20261219-142056`).
- **A build plan's schedule and a blueprint's "In job until" follow the Time
  format setting**, as calendar stamps. The fuel date on Corp Structures stays
  EVE time and says so.
