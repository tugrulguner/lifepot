# Trying extra food in a copy of your habitat

The food comparison starts from a living grazer in an ordinary fixed-rule game. It holds your original habitat still: neither the extra food nor a birth or death in a comparison branch changes the world you return to. The comparison is temporary, not a saved replacement habitat.

Both copies start with the same living organisms, food, hazards, inherited traits, generation, and random-number state. In one copy only, a fixed 3×3 patch around the grazer's starting cell gets up to four extra units per cell before each of the first six native steps. The patch wraps at the world edges and does not move with the grazer. Full cells receive nothing. Feeding stops after the sixth step; already-added food is not removed. Both copies step to the same generation and stop after 18 steps, at the habitat's observation limit, or when either copy ends, whichever comes first.

The family starts with the chosen grazer. Births count new offspring of that grazer and its growing branch-local family after the comparison begins. Living descendants omit the starting grazer and any of those new offspring that have died. Offspring that already existed before the comparison are not retrospectively enrolled. Numeric organism IDs in diverged branches do not establish cross-branch identity.

## Checking the measurements

For development verification, ten fixed-rule default worlds were advanced to generation 12. In each, the first living grazer in grid order was used for the comparison through generation 30. An independent reference stepped the native world directly, reconstructed the patch coordinates, and joined new living IDs to parent IDs instead of using the fork's birth-event observer. On all 360 branch frames it matched the fork's patch stock, cumulative food additions, family births, living descendants, generation and random-number state. All ten original snapshots remained unchanged.

For seed 29, grazer #1 had two new family births and no new descendants still alive in either copy by generation 30. The food pulse was real: 216 units were added, and the patch ended with 815 units versus 615 without the pulse. For seed 83, grazer #64 had five new family births in each copy, with three new descendants still alive in the fed copy versus two in the unchanged copy. These are two histories under the specified rule, not a general claim that extra food improves survival. Starting from identical random state also does not promise identical future random draws once different events occur.
