# Scope decisions — Nav and system note swatches use their own brighter tokens

_Recorded 2026-12-22._

- **The eight swatches have their own `--color-swatch-*` tokens, no longer the Clock kind tokens.** Shawn wanted the pilot's nav and system note tints about 45% more saturated. Changing the kind tokens would recolor every countdown, chart and legend that shares them, so the swatches diverge and the kinds stay as they were.
- **The picker wraps five to a row on a phone.** Nine chips in one row ran off the edge of the phone sheet. A vivid second row was considered and not built.
