# PI tabs: Plan, Map and Colonies

Design spec for the three Planetary Industry tabs. The Advisor tab retires.
Scope: [decision 20261005-114103](../../context/decisions/20261005-114103-pi-section-becomes-plan-map-and-colonies-tabs.md).
Published review page: <https://claude.ai/artifact/6Ms9osyfLW5nDAh1QNo9e5>.

**Cadence.** The refs assume the app default: restart extractors every day, haul every day (volumes are per day). The pilot can change both in PI settings; the app does not default to a 3-day restart or a weekly haul.

## Who each tab serves

1. **"I have planets. What do I do with them?"** This is the most common question. **Plan** ([plan.html](plan.html)) opens here when the pilot has colonies: quick wins first, then rebuilds as an alternative, then an in-game checklist.
2. **"What's the best thing to build, and which planets do I need?"** Plan opens here without colonies: ranked one-planet setups and nearby systems with the planet types. **Map** ([map.html](map.html)) is the visual explorer: planet types against product tiers, with what-if planets.
3. **"I need this specific product."** This is the existing Goal Planner, kept behind Plan's "Make a specific product".

**Colonies** ([colonies.html](colonies.html)) is the daily check: what to do next, by when, and which colonies need a look.

## New-player panel

Four AI agents role-played new players (new Omega, lowsec hauling-hater, nullsec with no planets, phone-first casual). All ranked the coach first, recipe cards second and the map last ("a circuit board"). Their asks went into Plan:

- one sentence per planet;
- "you can run up to 6 planets";
- hauling shown as risk (which ship it fits in, lowsec jumps);
- a real no-planets start with corp buyback pricing and a P2 filter;
- "Show me how" opening right where you tapped.

Three of them re-tested Plan and scored it 8, 8 and 7 out of 10.

## Deliberate differences (not built)

Five places where the app intentionally departs from these mockups, so a review should not flag them. Recorded in [decision 20261005-210436](../../context/decisions/20261005-210436-pi-design-refs-deliberate-differences-not-built.md):

- phone Map shows a tier list, not "Your best moves" / the trace (`map-phone*`);
- no "What matters more" on Find best (it lives on Make more only);
- no popover linking to the 60-second explainer; "New to PI?" opens the drawer directly;
- no planet diagram in "Show me how" (`plan-q2-show-me-how-*`);
- the Map "have" tag stays boxed.

## Reading the mockups

The sample pilots, nearby systems ("Sample system A") and alt characters are illustrative. Every number comes from a toy model: a flat 6,000 raw/h per planet, 10% customs and a Jita price snapshot. The app uses the real engine. **Verify against these mockups for structure, order, wording, icons and states, not numbers.**

Open from disk; icons load from `images.evetech.net`. The "Mockup only" switcher picks the sample pilot, shared across tabs via localStorage `piMock.pilot` / `piMock.market`.

## Design rules (summary)

The full rules are in [DESIGN-RULES.md](DESIGN-RULES.md); its `app-ref/` screenshots weren't copied.

- A box means "click me": static facts use type and colour.
- A Panel is the only bordered container, and Panels are never nested.
- Radius is 2px, with no gradients, glows or emoji.
- Tone colours carry meaning only, and accent is for interactive elements.
- Dense 11/12/14px type, with tabular numbers.

**Interaction cues: see `GRAMMAR.md` (DESIGN.md §6c overrides the mockups).**

The reference shots (`ref/`) these files mention were deleted on 2026-12-23; git history keeps them. `HANDOFF.md` is a record of the 2026-10 build, not a procedure to follow.
