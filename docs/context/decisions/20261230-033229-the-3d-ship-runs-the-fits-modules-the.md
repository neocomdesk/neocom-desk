# Scope decisions — The 3D ship plays a module when it is switched on; the full window only previews them

_Recorded 2026-12-30._

- **On the fitting page, switching a module on is what plays its effect.** It plays for about ten seconds, at least one full effect, then rests; switching it off stops it at once. There are no effect buttons there. Effects that ran for as long as a fit was open were distracting while editing it.
- **Opening a fit, undo, redo and changing ship play nothing**, so they load no module effect files either. A module that only moves to another slot plays nothing.
- **In the full window each kind of effect is one toggle, and more than two fold into one Modules button** (more than one in the bottom bar), so the controls stay short however full the fit is. The toggles start from the fit, loop until switched off, never edit it, and reset on close, as siege does.
- **Sun and dirt are part of the ship's look, not a preview:** kept per hull like its SKIN and background, shown in the ring too. They sit in the background's panel, renamed Scene, rather than taking a button of their own.
