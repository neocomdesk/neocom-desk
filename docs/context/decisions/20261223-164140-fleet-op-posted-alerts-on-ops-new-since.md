# Scope decisions — Fleet op posted alerts on ops new since the last download

_Recorded 2026-12-23._

- **The alert compares downloads the app already makes, while it is open.** There is no server push for it and no new read of Firestore.
- **An op is new when its server copy was written after this Character's previous download.** So the first download, a Character just added, and a corp or Community just joined never bring a burst of old ops.
- **Alerts list on, device pop-up off.** Several ops at once are one row in the bell.
- **Corp and Community ops start on, alliance ops off**, with every op type on.
- **"Only ops with a ship I can fly" starts on.** An op with no doctrine ships counts as flyable, and so does one whose fits or skills can't be read: a missed op costs more than an extra row.
- **Changing the choice never alerts on ops already downloaded.**
- **Never on an op one of my own Characters created, a Private or link op, or one that is over.** Two of my Characters who see the same op get one alert.
- **The choice is account-wide, not per Character**, and syncs with the other alert choices.
- **The Fleet ops table in Settings heads that column "Options".** "Warn ahead" stays on the tables that hold warn-ahead times.
