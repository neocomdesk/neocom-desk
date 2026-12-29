# Scope decisions — The ring shows CCP's render of the hull until the 3D ship is drawn

_Recorded 2026-12-29._

- **While the 3D ship loads, the ring's centre shows CCP's render of the hull, sized to the inner circle (the 256 px render on a phone, to arrive sooner), and fades it out once the viewer's `show()` resolves.** A black disc for the whole load was worse than a picture that changes into the 3D ship, above all on a phone. This replaces the earlier choice to draw no picture while loading.
- **The canvas is revealed on `show()` alone.** The warp pose and SKIN list load on their own, so a slow index file delays their buttons, not the ship.
