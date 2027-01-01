# Scope decisions — Market Price zones use the item panel rule and alert only when opted in (issue #8045)

_Recorded 2027-01-01 · issue #8045._

- **A Price Zone is the item panel's rule, not a second one.** Low or high means 20% or more below or above the 90-day median, with 30 traded days, so Price zones and the Browser never disagree about an item. The 90-day lowest and highest daily average is shown beside it.
- **Only items in a zone are listed.** Quickbar items that are low and items the active Character holds that are high; one line counts the rest.
- **Held items stay on the device** and come from the active Character, as the Quickbar and cost basis do. Assembled items and blueprint copies are left out.
- **At most 100 history reads, each cached for a day**: the Quickbar first, then holdings by value.
- **The alert is off until ticked, runs only in the open app, and follows the active Character.** It fires when an item moves into a zone, not for one already there. Closed-app zone alerts belong to the Discord DM ticket.
