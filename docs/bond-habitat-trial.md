# Daughter-bond habitat trial protocol

## Preregistered bounded panel

- Fixed seeds (the existing mobility-trial panel): `11, 29, 47, 83, 101, 137, 173, 211, 251, 307`.
- For every seed, run all six matched conditions: modes `off`, `inherited`, `fixed` crossed with food `scarce`, `rich` (60 trajectories total).
- Run from generation 0 through generation 180, retaining every transition; stop stepping if the public engine is terminal before then, and record the reached generation.
- One ca-9 grazer founder is supplied by the public factory. The only treatment inputs are seed, mode, and food. The same seed is paired across every condition.
- `off` must have no real bond edges in any frame; the runner fails if it does. `fixed` freezes only the bond-attachment propensity/trait; all other native mutation remains enabled. Do not interpret it as a mutation-off control.

## Operational measures

- A population survives the horizon if at least one live organism ID remains in the generation-180 frame. This is an operational endpoint, not fitness or ecological viability.
- A bonded group is a connected component of at least two live organism IDs using only edges in `BondFrame.bonds`. Proximity, shared ancestry, visual adjacency, propensity, and `formed` event history do not create group membership.
- Report presence of any bonded group per frame, largest connected-group size, final bonded-group count, and the longest consecutive run of frames with at least one bonded group. A bonded-group run lasting at least 10 frames is the preregistered operational persistent-group viability threshold.
- Count ordinary cell reproduction from newly seen live organism IDs with nonzero `parentId`; founders are not counted as births. This remains separate from bond formation, group splitting, and lineage adaptation.
- The legacy separation-only criterion remains descriptive; it is not included as an operational success in `confirmedSplits`. A prior connected group present for at least 10 consecutive generation frames that partitions retained prior IDs into two distinct components is only a split candidate under that older criterion. Newborn IDs cannot create a retained-ID piece. Reject a candidate if any daughter component also retains IDs from another prior connected group. The old one-extra-frame persistence rule is not evidence of fragment viability.
- Operational split success is stricter and preregistered before outcome inspection: each of the two or more separated retained-ID pieces must independently form a local bonded component of at least two live IDs, persist for 10 consecutive generations after the split, and show at least one post-split birth directly parented by a member of that same piece with a real bond to that newborn in the observation frame. Births before separation do not qualify. Daughter persistence windows run concurrently from the split observation's next generation; a missing generation, loss of all member descendants, merger with another prior component, or failure to reach the threshold prevents confirmation. A gap censors active candidates; losses, fusion, and failure to grow are non-positive, not relabeled geometry or dissolution events.
- Repeated success requires the exact previously confirmed viable daughter component itself to later meet the full split-and-growth gate. A sibling's event or another component in a shared ancestry/family is not a repeat. Cell IDs continue only via actual parentId links, and components remain separate local units; unrelated subbranches are never pooled for persistence or growth.
- `confirmedSplits` is a compact event list (`priorGeneration`, `splitGeneration`, `confirmedGeneration`, `priorGroupSize`, `daughterSizes`, `repeatedDescendant`); it contains no organism-ID arrays. `repeatedDescendantSplits` counts its repeated events, and `censoredSplitCandidates` reports candidates interrupted at the horizon or by observation gaps. `totalBirths` and `birthsByGeneration` remain unchanged for the runner's independent birth accounting.
- The default 10-frame minimum applies both to the pre-split source group and to each post-split daughter. `minimumViableGroupFrames` is retained as a test override. Presence of bonded groups, maximum size, and descriptive split candidates remain topology/persistence summaries, not fitness or ecological viability.

## Synthetic fixtures and runner

`src/game/bond-metrics.test.ts` covers births versus fragments, re-fusion/fusion rejection, growth after (not before) separation, independent growth of each local daughter, exact-daughter repeated success, unrelated-component non-aggregation, generation gaps, and true-bond-only/off baseline behavior. Short mechanics fixtures use `minimumViableGroupFrames` overrides; native summaries use the preregistered 10-frame threshold for both source groups and daughters.

Run `node research/run-bond-study.mjs` from the repository root to generate `research/bond-habitat-outcomes.json`. Set `BOND_HABITAT_SUMMARY_OUT` to a separate output file to check reproducibility. Optionally set `BOND_HABITAT_RAW_OUT` to a new external `.jsonl` path to stream raw frames (large, one complete seed/food/mode/generation record per line). The default does not write raw files. Do not commit raw frames.

## Limitations / claims boundary

This panel describes behavior of the implemented native rules for a fixed small seed panel. It is not evidence of adaptation, realism, group selection, causal advantage, generalization beyond these seeds, or open-ended evolution. Food is an environmental condition, not a randomized ecological replicate. Any observed repeated fragmentation is a descriptive event under the specified topology and persistence rule only.
