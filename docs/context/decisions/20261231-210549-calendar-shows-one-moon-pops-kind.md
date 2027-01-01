# Scope decisions — Calendar shows one Moon pops kind (issue #8009)

_Recorded 2026-12-31 · issue #8009._

- **A moon pop is one Clock Kind, "Moon pops", however the app learned of it.** One Extraction is one row: when it is a Shared Pop the shared rows win over the corp read (the pilot's Pop Time, the detail, the muted belt-expiry row), otherwise the row shows ESI's arrival and then natural decay. Replaces "the corp moon chunk row wins".
- **The saved hidden values stay `moonChunk` (a moon the pilot reads by corp) and `sharedMoonPop` (one known only by sharing), never `moonPop`.** Someone who hid only one of the two keeps exactly that hidden, shown as a mixed checkbox, until they tick it. Nothing migrates, and the synced Overview widget filter stays readable by an older app (dev and production share the data).
- **Colour `--color-kind-moon-pop: #e0d0a8` (sand) and the plain moon glyph.** Sand, not the corp kind's cool grey, which reads as the muted expiry row.
- **Nothing hides a corp-read moon that did not before.** "Shared moon pops by" leaves a moon the pilot reads by corp alone, and with corp moons hidden a Shared Pop of such a moon does not drop its in-game calendar event.
