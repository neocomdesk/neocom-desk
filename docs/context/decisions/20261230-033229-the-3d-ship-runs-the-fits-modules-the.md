# Scope decisions — The 3D ship plays a module when it is switched on; the full window only previews them

_Recorded 2026-12-30._

- **On the fitting page, switching a module on is what plays its effect.** It plays for about ten seconds, at least one full effect, then rests; switching it off stops it at once. There are no effect buttons there. Effects that ran for as long as a fit was open were distracting while editing it.
- **Opening a fit, undo, redo and changing ship play nothing**, so they load no module effect files either. A module that only moves to another slot plays nothing.
- **In the full window each kind of effect is one toggle, and more than two fold into one Modules button** (more than one in the bottom bar), so the controls stay short however full the fit is. They loop until switched off and never edit the fit.
- **The full window opens with every module off, siege included,** whatever the fit runs. A fit that starts everything at once hides the ship and each effect behind the others; from rest, each press shows one thing. Closing resets them, so every opening is the same. A tactical destroyer's stance is a shape of the hull, not a module, so it still starts from the fit's. There is no button to start everything.
- **Sun and dirt are part of the ship's look, not a preview:** kept per hull like its SKIN and background, shown in the ring too. They sit in the background's panel, renamed Scene, rather than taking a button of their own.
