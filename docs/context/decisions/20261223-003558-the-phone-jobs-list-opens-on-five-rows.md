# Scope decisions — The phone Jobs list opens on five rows and stays folded on a plan

_Recorded 2026-12-23._

_Narrows decision `20261207-101409` (issue #7208), which opens Active Jobs on load on a phone._

- **On a phone, Active Jobs still opens on load, but on its first five jobs in the current sort, with "Show all N jobs" under them.** The rows still come first. With 155 jobs across a pilot's Characters the open list was about 20,000 px tall and pushed the tabs and the page itself out of reach. A job named by a deep link is shown even when it is not in the first five. Using the caret, like pressing Show all, lists every job from then on.
- **On a Build Plan or Build Group page the list stays folded on a phone.** The pilot opened that plan or group, so it comes first; the compact Jobs header stays and one tap opens the list.
- **Desktop is unchanged:** the list stays folded until the pilot opens it.
