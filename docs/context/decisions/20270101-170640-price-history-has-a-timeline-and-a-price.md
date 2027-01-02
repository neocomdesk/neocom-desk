# Scope decisions — Price history has a timeline and a price axis the reader can zoom

_Recorded 2027-01-01._

- **The dates shown are one window.** The 7d, 30d, 90d, 1y and All buttons are presets of it and the timeline strip sets it freely. Only the preset is stored. Every figure on the tab follows the window.
- **The price scale auto-fits until the reader moves it.** Auto-fit lets a daily high or low far from the rest (beyond a quarter of the bulk's span) run off the pane; drawn lines are never clipped, and the tooltip and table keep the true figures.
- **A plain wheel keeps scrolling the page.** Zoom is wheel over the price axis or Ctrl / ⌘ + wheel, because the chart sits above a long table and inside modals.
- **The X axis is calendar days.** A day nothing traded keeps its slot.
- **The day table opens newest first.**
- **The moving-average window follows the days shown:** 3 days at a week or less, 7 above it.
