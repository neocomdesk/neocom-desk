# Scope decisions — Fitting ring follows the in-game ring

_Recorded 2026-12-23._

- **A click on a module still steps its state; the radial menu belongs to a whole rack.** The in-game ring does the same: a small ring button between racks opens a six-wedge menu (Unfit all, Online all, Overload all, Offline all, Unload charges, Browse modules) that acts on every module in the high, mid or low rack. Rigs and subsystems have no states or charges, so they get no button. The menu opens on a click and stays open until a wedge, an outside click or Escape.
- **The right-click menu on a module is unchanged.** It keeps everything the radial menu does not cover (variations, mutation, copy, move, per-module charge).
- **The gauge scales moved to the in-game positions.** CPU (blue) and powergrid (red) both start at the lower right and run apart; calibration is a short scale on the left. An over-budget gauge turns red and pulses (not under reduced motion), and the readouts under the ring, with their Fix links, are unchanged.
- **Overloaded modules read red in the ring**, as in the game; the module list keeps its amber. A module's state shows on its slot border only; nothing is drawn over the icon.
- **Empty slots carry a faint glyph for their rack** (three arms high, slanted tick mid, upright tick low, rotated dashed circle rig), and positions the hull lacks are blank and darker. The legend that explained the glyphs is not drawn: the shapes are self-evident.
- **The ring band is about 55% opaque** and the 3D hull view extends under it. This rules out an opaque band; the hull is fitted to the larger view, so it draws somewhat larger than before.
- **Not in this change:** the hover stats card (optimal and falloff, damage per second, tracking) and the F-key labels, which need module attribute data the ring does not have yet.
