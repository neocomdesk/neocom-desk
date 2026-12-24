# Scope decisions — The Local list opens on our daily kill files

_Recorded 2026-12-24._

- **The daily kill index job also writes one small summary per pilot shard**, `kills/index/pilot-summaries/`:
  90 days of kills grouped by day, system, ship and attackers (counted to 4, the gang threshold), and the
  days of losses. Measured on 2026-12-24 at about 13 to 23 KB a file, against about 400 KB for the full
  shard. It costs 1,024 more R2 writes a day, about 31,000 a month.
- **A pilot in a pasted Local shows these first**, dated in "Kills checked", and zKillboard replaces them
  for the first 40 names as before. When zKillboard cannot be reached they stay instead of a blank row.
- **Names 41 to 200 show the daily files only.** The 40 limit is a courtesy to zKillboard; our files have
  none. 200 is about 3.5 MB; past that a name is still "Not looked up".
- **The threat level on daily data uses 90-day kills against losses** in place of zKillboard's all-time
  ratios, so it can change when zKillboard answers. A kill is placed at midday UTC of its day.
- **A daily copy never covers a zKillboard answer**, or a stored one still in use: up to a day old for the
  first 40, up to 30 minutes old for the rest, which are not read again. It is not stored on the device.
  A summary over a week old is ignored.
- **Daily kills show whole days** ("1d ago"), since only their day is known.
- No likely fit on the row: it needs the full shard. The pilot's own page, one click away, has it.
