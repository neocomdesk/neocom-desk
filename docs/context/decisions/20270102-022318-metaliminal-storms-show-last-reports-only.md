# Scope decisions — Metaliminal storms show last reports only (issue #8074)

_Recorded 2027-01-02 · issue #8074._

- **Source is EVE-Scout's `/v2/public/observations`**, pilot-reported, cached an hour. ESI has no storm route. The copy says where a storm was last reported; no forecast.
- **Strength is gate distance from the reported centre:** 0–1 jumps strong, 2–3 weak. With two storms on a system both are named, the stronger (then the nearer, then Electric) sets the colour.
- **The one effect stated is no cloaking (Electric).** Mining, warp speed, resist and damage figures are left out: CCP can change them and the app would lie.
- **A storm system never folds into a Quiet stretch**, so its tag is always on screen.
- **A failed read never reads as no storm:** the layer shows its failed state and Route Safety says storms are unavailable.
- Routing around storms, a storm alert and Find nearest are out.
