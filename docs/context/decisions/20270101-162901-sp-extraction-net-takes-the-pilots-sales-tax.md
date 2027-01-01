# Scope decisions — SP extraction net takes the pilot's sales tax and broker fee off the injector sell (issue #8040)

_Recorded 2027-01-01 · issue #8040._

- **Net per extraction = Large Skill Injector lowest sell at the saved market hub, less that Character's sales tax and broker fee (a listed sell order), less the Skill Extractor lowest sell.** Fees come from the same engine as Open Orders, with NPC base rates when skills are unknown. Either side with no sell orders shows "No sell orders at <hub>", never 0. A negative net is shown as is. Because fees differ by pilot, the Characters footer shows the total and a low-to-high figure per extraction instead of one shared figure.
