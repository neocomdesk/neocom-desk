# Scope decisions — A killmail has a tab for the kills around it from zKillboard related

_Recorded 2026-12-24._

- **A tab of its own, `infoTab=nearby`, never on the killmail itself.** It was first built as a section above
  attackers and cost; Shawn turned that down: the page then told two stories, and a total for the area
  competed with the ISK lost. The Killmail tab is about this ship, Kills nearby is about the place, and
  the second has its own link for the stream, where tabs are hidden and the title names the view. The
  SRP, insurance and popular-fit dialogs have no such tab: they judge a payout or a fit.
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
- **No ISK on the nearby tab.** The only figure is the number of kills.
- **The map is flat and small**: systems within two jumps (one when that is more than 14), spread so
  names stay readable, security colour on the dots, the kill count in the circle. Only
  the system and its neighbours are read, so the ring beyond is drawn at half strength. Wormhole
  systems have no gates to draw, so they show the list alone.
- **On stream a failed read shows the killmail instead**, so a link never airs an empty panel or an
  error. Off stream it is `LoadFailedState` with a retry.
- **zKillboard is asked only when the tab is opened.**
