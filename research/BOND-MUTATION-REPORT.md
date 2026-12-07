# When a daughter inherits a different attachment value

In this grid, attachment propensity sets a newborn’s chance to form a bond with its parent. It is not a measure of how long an existing bond will last. Start **Bond habitat** in inherited mode. Watch a real division, then open **Compare family histories**. The counterfactual uses the parent’s value for that daughter before the attachment draw. It does not disable mutation throughout her family.

## What the paired worlds showed

In the default rich habitat, seed 1847, parent #1 had value 80 and daughter #2 received 72. Both versions of #2 attached at that birth. At generation 180 both had 710 living descendants (not counting #2). That is a tie on this measure, not a claim that every bond or event was identical.

In the fixed panel, with scarce food, the observed mutation yielded more living descendants than the parent-value branch in three seeds, fewer in three and the same number in four. With rich food it yielded fewer in two and the same number in eight. For example, scarce seed 11 ended at 1,310 versus 1,288 living descendants; scarce seed 83 ended at 52 versus 79. The 20 pairs reached generation 180. Each eligible newborn was chosen before downstream behavior was inspected; no search for a successful lineage was used in this panel.

## Reading a piece count

A lineage is not the same thing as a connected structure. A living descendant may be unbonded or far away. For the piece readout, use only active bonds between living members of this daughter’s lineage, including the daughter herself. A split requires retained members in at least two successor components; death without a partition is not a split. Each resulting piece is a candidate, including a piece retaining the original daughter. Credit it once if it subsequently grows through an internal bonded birth, following membership across consecutive frames. A birth on the separation step is not later growth. Lose ambiguous continuations; if a piece splits again, trace the new pieces separately. Adjacency alone, multiple births in the same piece, and unrelated families do not create extra credits. This differs from the older, stricter trial that required every sibling piece to grow and persist for ten frames.

The two branches are counterfactuals for one world, not independent populations. The readouts do not show adaptation, prove an advantage of mutation, or imply the marked birth caused every later split.

[Protocol](BOND-MUTATION-DESIGN.md) · [Measured rows](bond-mutation-outcomes.json). From the repository root run `node research/run-bond-mutation.mjs`, optionally passing an alternative output path. Rows list arms in observed, parent-value order. Positions are zero-based grid indices at birth; a missing post-step parent position is null.
