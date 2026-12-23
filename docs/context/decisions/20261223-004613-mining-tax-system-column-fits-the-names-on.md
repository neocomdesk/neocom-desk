# Scope decisions — Mining Tax System column fits the names on screen

_Recorded 2026-12-23._

- **The System column is sized to the longest system name on screen, in tiers like Character and Status, and keeps the security value whole.** Fixed at 6rem, a name like Nourvukaiken pushed its security value onto the Payee name. The widest tier fits every system name in the game. If a name still does not fit, the name truncates with a hover hint and the security value never shrinks, because it is the shorter of the two and a clipped number misreads. This extends 20261209-140527, which sized the other columns the same way.
- **When the Character column shows and the tab is too narrow for Est. value, System stops at 8rem and longer names truncate.** At 1024px with the sidebar open, the full width left Payee one letter wide, which 20261209-140527 rules out.
