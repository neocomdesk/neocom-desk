# Scope decisions — The character filter disappears for a one-character account

_Recorded 2026-09-08._

- **The filter is not rendered at all for an account holding one Character.**
  "This character" and "All characters" both resolve to the same pilot, so the
  control cannot change anything — `OpenOrdersPanel` already gated its own
  strip this way. This does _not_ extend to Settings' Defaults panel: that
  picker is an account-level synced preference that takes effect the moment a
  second Character is added, so it stays visible with one.

- **Discoverability is still the reason the filter renders while pinned to
  "This character."** #607's original constraint holds unchanged — an idle
  panel is the single best moment to find the cross-character view, because
  "nothing running here" is when the pilot most wants to know what an alt is
  doing. So the empty state keeps the filter rather than dropping it.
