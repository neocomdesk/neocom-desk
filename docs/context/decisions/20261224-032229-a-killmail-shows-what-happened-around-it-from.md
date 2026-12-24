# Scope decisions — A killmail shows what happened around it from zKillboard related

_Recorded 2026-12-24._

- **What happened sits in the Killmail dialog, not behind a tab.** The question a reader has (who died,
  where, what else was going on) took a map, a zKillboard page and several killmails to answer. It is
  one section under the victim, above attackers, cost and fit, so a link shows it with no click. The
  SRP, insurance and popular-fit dialogs leave it out: they judge a payout or a fit, and stepping
  through losses would ask zKillboard again at every step.
- **zKillboard's `related` answer, not the kill feeds.** `api/related/<system>/<YYYYMMDDHH00>/` covers
  the hour before to two hours after for a kill of any age, names included, in one request. The
  `pastSeconds` feeds only reach recent kills and were seen on 2026-12-24 to stop at 200 rows a page.
- **One request for the system, then one per system a jump away, one at a time.** Every kill in the same
  system and hour shares those answers (kept 10 minutes). The first refusal stops the rest, and the
  line under the count then names only the system, so a gap never reads as "no kills next door".
- **An hour either side, always.** The window is the same whatever minute the kill fell in, and the text
  says so. NPC kills are left out.
- **Ties are facts between two killmails**: Attacker lost, Victim on the kill, Same attackers (the
  linked-kills rule, `sharesAGang`: two shared pilots, or one when either side had one), Corpmate lost (player
  corporations only). No verdict wording such as camp or gang.
- **This kill's own row has no value.** The header's ISK lost is at Jita prices and zKillboard's is not;
  two figures for one ship would read as an error. The total destroyed is zKillboard's.
- **The map is flat and small**: systems within two jumps (one when that is more than 14), spread so
  names stay readable, security colour on the dots, the kill count in the circle. Only
  the system and its neighbours are read, so the ring beyond is drawn at half strength. Wormhole
  systems have no gates to draw, so they show the list alone.
- **On stream a failed read removes the section.** The killmail is then the page it was before; no
  empty panel and no error on air. Off stream it is `LoadFailedState` with a retry.
- **The total destroyed shows only when every kill has a value**, so it never leaves one out silently.
