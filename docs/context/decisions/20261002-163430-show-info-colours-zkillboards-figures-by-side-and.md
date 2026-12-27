# Scope decisions — Show Info colours zKillboard's figures by side and sign

_Recorded 2026-10-02._

- **Kills read green and losses red on every Show Info tab, without a sign.**
  Also the user's call. They borrow `isk-pos`/`isk-neg` because a kill and a
  loss are the same gain/loss pair those tokens mean for ISK; the sign
  DESIGN.md §6 asks for is carried by the tile's own label ("Kills",
  "Losses") instead, which no reader can take the wrong way round. ISK
  destroyed and ISK lost stay uncoloured.
