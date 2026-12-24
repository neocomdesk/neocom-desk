# Scope decisions — Fight index keeps fights frozen once they leave the two hour kill window

_Recorded 2026-12-24._

- **The fight list is rebuilt only from the last two hours of kills.** A fight that began before that window keeps the figures it last had, for seven days. This avoids holding more kills in the kill store run record or re-reading day files every run. A fight running longer than two hours stops growing in the list; its battle report is still read from the kills themselves.
- **The list holds fights of at least 5 linked kills and 6 pilots.** A search by system reads that system's own kills and has a floor of 2 kills.
