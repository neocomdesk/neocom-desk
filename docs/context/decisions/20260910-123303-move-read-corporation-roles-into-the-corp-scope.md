# Scope decisions — Move read_corporation_roles into the corp scope group

_Recorded 2026-09-10._

- **`useCorpAccess` gained a fifth state, `not-granted`, rather than folding this into `roles-without-grant`.** Folding would put the Grant-access banner (`CorpGrantPrompt`) in front of every character who has never granted the group, including the ~95% who hold no corp role at all — exactly the consent-nagging round 42 exists to prevent, and the banner's copy names the roles held, which are unknown in this state. `not-granted` renders as nothing everywhere `none` and `roles-without-grant` already do (no nav item, no tab, no lock), and `CorpGrantPrompt`'s render condition stays pinned to `roles-without-grant` alone, so it is excluded automatically. Only the Settings Corp access row (`CorpAccessPanel`) surfaces it, with its own Grant button and a "Unknown until granted" Roles cell.
- **The corp-nav visibility gate (`Layout.tsx`'s `CorpNavItem`, `state !== 'ready'`) needed no change.** It already hides for any non-`ready` state, so it hides for `not-granted` the same way it already hid for `none` and `roles-without-grant` — no separate "has this character opted in" flag was needed.
- **`read_corporation_roles` belongs to the `corp` Permission, on by default since `20261112-075549`.**
