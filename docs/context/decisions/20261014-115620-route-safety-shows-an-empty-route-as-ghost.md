# Scope decisions — Route Safety shows an empty route as ghost rows

_Recorded 2026-10-14._

- **Before a route exists, the route area shows ghost rows in the shape of the
  itinerary, and the preference cards state no facts and no strip.** A box of
  dashes told the pilot nothing and, on a phone, pushed the prompt to the foot
  of the screen; the cards keep their names because they are still the way to
  pick a preference (a phone shows only the segmented control). DESIGN §6a
  prefers a spinner to a skeleton, and that still holds for anything loading.
  This is not loading: nothing is coming until a destination is picked, so the
  page shows what it will hold, with the existing "Pick where the route starts
  and ends" heading and hint kept as the message. The ghosts are `aria-hidden`.
  It is the one skeleton in the app, and it applies only to an empty Route
  Safety.
- **The destination is a search field on the page, and a trip with no stops
  offers quick picks: the five trade hubs and the nearest Incursion's staging
  system.** The add-stop button hid the only thing a new visitor can do behind
  a click. A quick pick is a place to go, not a recommendation. The nearest
  Incursion is offered only when its distance is known, and a system already
  on the trip is left out.
- **Route rules and Incursions near you sit in a right column beside the
  route; the preference cards and the Stops sit above it, full width.**
