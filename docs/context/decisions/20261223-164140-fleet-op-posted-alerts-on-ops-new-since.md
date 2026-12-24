# Scope decisions — Fleet op posted alerts on ops new since the last download

_Recorded 2026-12-23._

- **The alert compares downloads the app already makes, while it is open.** There is no server push for it and no new read of Firestore.
- **An op is new when the server first saw it posted after this Character's previous download, both on the server's clock.** The op carries `postedAt`, which edits and starts keep, and the list carries `listedAt`. An op stored before `postedAt` existed never alerts, and nothing alerts until the functions that send both are deployed. So the first download, a Character just added, and a corp or Community just joined never bring a burst of old ops.
- **Alerts list on, device pop-up off.** Several ops at once are one row in the bell.
- **Corp and Community ops start on, alliance ops off**, with every op type on.
- **"Only ops with a ship I can fly" starts on.** An op with no doctrine ships counts as flyable, and so does one whose fits or skills can't be read: a missed op costs more than an extra row.
- **Turning the alert, every channel or all notifications off forgets the last download.** On a device that polled while it was off, turning it back on starts like a first download. A device that was closed the whole time never saw it go off, so it still holds its old download and can alert at once on every op posted since. The off time is not synced to fix that.
- **An empty audience or type choice alerts on nothing**, and the panel says so.
- **Changing the choice never alerts on ops already downloaded.**
- **Never on an op one of my own Characters created, a Private or link op, or one that is over.** Two of my Characters who see the same op get one alert.
- **The choice is account-wide, not per Character**, and syncs with the other alert choices.
- **The Fleet ops table in Settings heads that column "Options".** "Warn ahead" stays on the tables that hold warn-ahead times.
