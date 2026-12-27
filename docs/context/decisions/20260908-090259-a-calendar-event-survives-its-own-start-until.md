# Scope decisions — A calendar event survives its own start

_Recorded 2026-09-08._

- **A started calendar event stays on the board, for 14 days (`20261111-175951`).**
  `GET /characters/{id}/calendar` returns the next 50 events _from now_, so an
  event leaves the response the moment it begins, and the cache replaces its row
  wholesale. A fleet op that runs for four hours therefore disappeared from
  `/calendar` at exactly the hour it was happening. Events read by
  `features/character/calendar.ts` are now the union of ESI's answer and the
  events it dropped only because they have already started. This rules out
  reading the calendar cache as "what ESI last said" — for this one endpoint it
  is "what ESI last said, plus what it stopped saying for a reason that is not
  about the pilot".
- **Started-or-not is the whole discriminator, and it is enough.** Gone from the
  fresh read _and already started_ means ESI trimmed it; gone _and still
  upcoming_ means it was deleted or the invite withdrawn in game, because ESI
  would have returned it. So absence is only ever forgiven on the started side.
  This rules out retaining by "keep whatever we
  last saw" — which would leave a cancelled event on the board with
  nothing to remove it.

- **Retention lives in the calendar data layer, not in either consumer.** The
  `/calendar` map, rail and ticker and the Foreground Poller's calendar domain
  read the same function, so a board that lists a running op while the poller's
  snapshot has forgotten it is not expressible. This rules out fixing it in
  `pollDomains.ts`'s `toSnapshot` alone, which would have left the page wrong.
- **`calendarEventStarting` depended on this to fire at all.** The diff looks for
  an entry whose `startMs` is newly in the past — in a list ESI had already
  dropped it from, which it could only ever win by racing a cache. The event's
  wording change is downstream of the retention change, not beside it.
- **A past day holding a retained event is not hatched.** The hatch claims a
  day is structurally incapable of holding anything; a cell with a running op
  in it is visibly capable, and hatch-plus-dot contradicts itself. Empty past
  days keep it, which is the case it was written for. This rules out reading
  the hatch as "before today" rather than as "nothing here is knowable".
- **A running event's countdown reads "Started", not "Overdue".** Every other
  kind past its clock really is late; a calendar event past its clock is under
  way, and these rows exist precisely because it is. This rules out reusing the
  one overdue string across all six clock kinds.
