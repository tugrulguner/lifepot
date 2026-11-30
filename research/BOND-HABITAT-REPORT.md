# Do detached pieces grow and split again?

In this single-founder grazer habitat, some bonded groups fragmented, both separated pieces grew by bonded births, and some resulting groups did this again. The simulator supplies a parent–daughter tether, its local movement constraint and its probability of release. It does not supply a colony shape or a reward for fragmenting. There are no predators in this panel; cells compete for local food and empty sites.

We compared 10 fixed seeds in each condition for 180 generations. A source group had to persist for 10 frames, then split into distinct pieces containing retained members. For confirmation **every** piece had to continue uniquely, grow through a later locally bonded birth, and persist as a bonded group for 10 consecutive frames. Further fragmentation before confirmation, ambiguity, fusion and dissolution are not successes. A repeat is a subsequent qualifying split of a previously confirmed daughter, not any later break in the same world. Boundaries and censoring are described in [the protocol](../docs/bond-habitat-trial.md).

| Mode | Food | Worlds with a confirmed split (of 10) | Confirmed splits | Worlds with a repeat (of 10) | Repeat splits |
|---|---|---:|---:|---:|---:|
| Off | Scarce | 0 | 0 | 0 | 0 |
| Off | Rich | 0 | 0 | 0 | 0 |
| Fixed propensity | Scarce | 6 | 28 | 2 | 2 |
| Fixed propensity | Rich | 6 | 26 | 1 | 1 |
| Inherited, mutating propensity | Scarce | 7 | 30 | 3 | 7 |
| Inherited, mutating propensity | Rich | 7 | 23 | 1 | 1 |

For a playable example, take the first qualifying inherited run in panel order: seed 11, scarce food. At generation 115 organisms #53 and #97 belonged to a two-cell bonded group. By generation 116 they were separate. At generation 133 each piece was a two-cell group and satisfied the persistence and bonded-birth requirements. The habitat’s three observation stops reconstruct those generations with the same engine; they do not insert events.

All 60 runs reached the horizon. The off arm has no bond-forming rule, so zero bonded splits there is a structural control, **not** evidence of an evolutionary advantage. Fixed-propensity worlds also repeated fragmentation; variation in that trait is not required for the behavior. Seed changes affect both the initial world and the founder propensity; the causal comparison is not between arbitrary seeds. Nothing here demonstrates group-level selection, differentiated cells, or a biological origin of multicellularity.

Reproduce: `node research/run-bond-study.mjs` from the repository root. The [per-condition results](bond-habitat-outcomes.json) retain ordinary births, population, formed/released/lost bonds, fragment outcomes and the first confirmed event when present. Two complete runs matched byte-for-byte. An independent engine-only tally agreed on all 60 endpoints, ordinary birth counts, and bond formations, losses and releases.
