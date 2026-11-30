# CA-9 occupied-component cohort study

**Design.** Ten predeclared seeds; at generation 15 choose the largest occupied connected component (ties: lowest cell index). Track its component lineage through consecutive generations using only a unique reciprocal `continued` matcher link. Stop at the first non-continuation and report the matcher status as the stop reason. Founder retention is counted inside the continuing component, not across the whole world. Displacement is the minimum toroidal Chebyshev distance between a founding cell and a current component cell.

For food comparison, controls are empty cells at generation 15 with food exactly equal to the rounded initial component mean. The runner samples 100 deterministic with-replacement draws of the selected component's cell count from this pool. If there are no eligible sites, it records zero draws and no matched control mean. The comparison is descriptive and food-conditioned; it is not a causal estimate.

## Results

All ten seeds selected a component containing 4–7 cells. Six tracks stopped at generation 16; four continued for one step and stopped at generation 17. Stop statuses were three merges and seven splits. No track reached a second consecutive generation. Available one-step food/control means are reported only for the four continuers; 100 draws were used per such seed.

| Seed | Cells / founders | Food match | Eligible empty sites | Control draws | Stop | One-step retention | Displacement | Component food / control mean |
|---:|---:|---:|---:|---:|---|---:|---:|---:|
| 11 | 7 / 7 | 43 | 0 | 0 | merge | — | — | — |
| 29 | 5 / 5 | 31 | 5 | 100 | split | — | — | — |
| 47 | 5 / 5 | 44 | 1 | 100 | split | — | — | — |
| 83 | 4 / 4 | 29 | 9 | 100 | split | 4/4 | 0 | 14.25 / 31.00 |
| 101 | 6 / 6 | 45 | 0 | 0 | merge | — | — | — |
| 137 | 7 / 7 | 37 | 5 | 100 | split | 7/7 | 0 | 32.50 / 39.00 |
| 173 | 6 / 6 | 44 | 0 | 0 | merge | — | — | — |
| 211 | 4 / 4 | 56 | 49 | 100 | split | 3/4 | 0 | 40.80 / 58.00 |
| 251 | 5 / 5 | 34 | 4 | 100 | split | 5/5 | 0 | 25.71 / 36.00 |
| 307 | 5 / 5 | 36 | 3 | 100 | split | — | — | — |

A dash means the link failed at the first adjacent-generation comparison, so no post-selection measurements exist. These results describe a brief tracking window, not sustained cohort behavior. They make no causal claims and no claim about 180 ten-generation intervals.

## Reproduce and validate

Run from the repository root:

```sh
node research/run-ca9-cohort.mjs research-output/ca9-cohort
```

This writes raw and summary JSON to the supplied output directory. The report was regenerated from two fresh runs in `research-output/cohort-fixed-1/` and `research-output/cohort-fixed-2/`; their raw JSON parsed identically across all ten seeds. Positive regression fixtures verify (1) joining generation-15 patch IDs to generation-16 IDs and (2) counting founder membership in the selected component rather than in the world. The test also exercises ambiguous/merge stop classification and empty-site matching.
