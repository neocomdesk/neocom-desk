# Scope decisions — Colonies headers read an alt's cached planet cap (issue #7754)

_Recorded 2026-12-22 · issue #7754._

- **Each Character header on Colonies shows planets used and the cap, and an alt's cap comes from its skills already cached on the device.** Supersedes "the roster never reads an alt's skills" of decision 20261005-235457 for this count only. No ESI call is made for an alt. Alt ISK figures still price with every skill unknown, so their tooltip now says the skills are left out, not that they are unknown.

- **No cached skills means the used count alone.** The cap is never assumed. An alt with no colonies gets a header only when its cap is known; otherwise it stays in the "No colonies" footnote.
