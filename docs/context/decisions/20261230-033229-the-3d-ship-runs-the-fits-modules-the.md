# Scope decisions — The 3D ship runs the fit's modules; the full window only previews them

_Recorded 2026-12-30._

- **On the fitting page the module states are the control.** An active or overloaded module shows its effect on the ring's ship; there are no effect buttons there.
- **In the full window each kind of effect is one toggle, and more than two fold into one Modules button** (more than one in the bottom bar), so the controls stay short however full the fit is. The toggles start from the fit, never edit it, and reset on close, as siege does.
- **On the fitting page a cloak shows only when no other module is active.** Every new module starts active, so otherwise any fit with a cloak would open with its ship hidden and its other effects dark. The full window's Cloak toggle has no such limit.
- **Sun and dirt are part of the ship's look, not a preview:** kept per hull like its SKIN and background, shown in the ring too. They sit in the background's panel, renamed Scene, rather than taking a button of their own.
