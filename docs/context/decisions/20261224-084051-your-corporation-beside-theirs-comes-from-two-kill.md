# Scope decisions — Your corporation beside theirs comes from two kill reports

_Recorded 2026-12-24._

- **Show Info on another corporation or alliance sets your corporation's figures beside theirs**: kills of
  each other in the last 90 days and the latest one, kills and losses in the last 30, and the hours each is
  active. "Your corporation" is the active character's.
- **Each report lists every corporation and alliance the group killed**, with a count and the latest day. Your
  losses to them are their kills of you, so the two reports answer both sides and no loss row needs its
  attackers. No history is read again and no file is added.
- The list makes the report files larger: about 8 KB packed for a corporation shard and up to about 40 KB for
  the largest alliances (measured 2026-12-24).
- **Hidden** for your own corporation, for the alliance your corporation is in, in an NPC corporation, and
  when either side has no report.
- Each row of hours is shaded by its own busiest hour, since a large alliance would otherwise hide a small
  corporation's pattern.
- No verdict on who is winning: the figures are stated side by side.
