# Scope decisions — A tab bar scrolls sideways instead of squeezing

_Recorded 2026-09-07._

- **A tab bar that outgrows its frame scrolls sideways; it never squeezes and
  never wraps.** There is no second line to wrap onto — the baseline is one
  hairline across the page — so the only alternatives were compressing the
  items or losing them off the right edge. On a 390px screen this is not a
  corner case: Settings' four tabs, Market's four and Wallet's three all run
  past it, and flex's default shrink turned that into cramped, wrapped words
  rather than a row you could get to. `shrink-0` and `whitespace-nowrap` on
  the item are what give the scroller something to scroll.

- **The scroller is a wrapper around the tablist, never the tablist itself.**
  The active item's `-mb-px` deliberately hangs 1px past the bar's content box
  so its 2px accent covers the 1px baseline, and a scroll container clips
  exactly that overhang — `overflow-x-auto` on the bar would have thinned every
  active underline in the app from 2px to 1px, in the one place this control
  carries state. Wrapping leaves the overhang inside a box whose own overflow
  is visible, so the baseline mechanism is untouched. The bar itself takes
  `w-max min-w-full`: the hairline then spans the full scroll width instead of
  stopping at the viewport edge mid-swipe, and an unwrapped bar is unchanged,
  because with nothing to overflow `w-max` resolves to the `min-w-full` floor.

- **The scrollbar is hidden; a chevron over a cleared edge is the affordance,
  on phones too.** A native horizontal scrollbar is drawn in the bottom few
  pixels of its scroller, the same pixels as the baseline and the active
  underline. A cut-off tab behind a short fade was not enough on a phone: it
  read as broken text ("BATTLI"). `overscroll-x-contain` keeps a swipe that
  runs out of tabs from chaining into the page or a browser back gesture.

- **`Tabs` and the `NavLink` sub-navs scroll the current tab into view.**
  A selection can change from outside the strip (a deep link, a route
  change). A sub-nav stops re-revealing once the reader moves the strip.
