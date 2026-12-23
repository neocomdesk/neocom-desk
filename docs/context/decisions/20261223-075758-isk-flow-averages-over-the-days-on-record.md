# Scope decisions — ISK flow averages over the days on record, not the whole range

_Recorded 2026-12-23._

- **"Average per day" divides by the days on record, capped at the picked range.** It divided by the whole range, so 30 days of history viewed at 1y read about 12 times too low. The count starts at the oldest entry of any picked Character.
- **Never fewer than 30 days, or the range when it is shorter.** ESI reports the last 30 days even when nothing happened in them, so an only sale yesterday is not a daily rate. 7d and 30d are unchanged.
