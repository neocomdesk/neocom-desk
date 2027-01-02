# Scope decisions — Star Map region view relaxes position2D in the client

_Recorded 2026-12-02._

- **The Star Map gains a region view, a second way in beside the one zoomable map.**
  This replaces "No region-by-region pages" in `20261201-150551`: the player asked for
  EveSynapse's tactical region view, where every system in a region has room for its name.
  It is a view of the same tab (`?region=`), not a page. New Eden stays the default.
- **The region layout is `position2D`, pushed apart in the client.** Each region's systems
  are fitted to a 1000-unit frame and relaxed until no two are closer than `REGION_GAP`,
  anchored to their start places, so neighbours keep their sides. It is pure,
  deterministic and memoised; the worst region takes about a quarter of a second once, exits included. No bake, no new
  data file. EveSynapse starts from the true 3D positions; we have only `position2D`.
- **Every gate leaving the region is drawn as an exit** (#8075): a small hollow marker beside its
  border system, labelled "System → Region"; a click opens that region with the system selected.
  An exit is not a region member (no Color by figure, no count), never moves a region system and
  claims no compass direction. A system reached from two border systems appears beside each. Only
  one gate out is shown, and Faction Warfare's maps have none.
- **The full map names the region under its centre in a corner** while system names show. Large
  names behind the systems were rejected: the name's anchor is usually off screen when zoomed in.
- **Left out for now:** zooming in to enter a region, and the 3D view (#6899). EveSynapse's code is not copied
  (its licence is "Other"), only the idea.
