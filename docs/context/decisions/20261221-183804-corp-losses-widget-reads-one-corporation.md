# Scope decisions — Corp losses widget reads one corporation

_Recorded 2026-12-21._

- **The Corp losses widget covers the active pilot's corporation only, with no all-corporations merge.** Detected Losses are read through a server action per corporation, and an account whose Characters sit in several corporations would need one read per corporation plus a merge like the SRP widget's. Nobody has asked for it, and the officer Detected losses tab stays the place to look at one corporation in full. It rules out an `All` scope total until a second corporation actually needs it.
- **The widget counts and lists the last 7 days, while the tab lists 30.** The headline and the table must agree, so both use the same window; the widget links to the tab for the rest.
