# Scope decisions — A Remap Marker can carry its own implants and accelerator

_Recorded 2026-12-23._

- **A Remap Marker's saved setup may include `implants` and `accelerator` beside its five attributes.** The fields are optional and additive, so older clients keep reading the attributes. Implants are stored only when they differ from those already plugged in, and stay plugged in past later markers that store none, as in game. The accelerator is stored as a bonus and a duration that starts when training reaches the marker, not as an expiry date, and it replaces a running one rather than stacking.
- **The simulator is the only marker editor.** It replaced the attribute-only marker dialog.
- **Applying to the whole plan writes the plan's What-If implants and the character's accelerator, and a changed remap replaces every Remap Marker with one at the start.** The dialog says how many markers go before you apply. A whole-plan change of implants or accelerator drops the markers' own. Re-planning remaps with the optimizer discards marker setups; "Use my remap markers" keeps them. The accelerator is per character, so it applies to every plan.
