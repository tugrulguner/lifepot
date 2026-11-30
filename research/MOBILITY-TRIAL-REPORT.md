# Founder mobility × food availability trial — results

## Frozen design and accounting amendment

The treatment design and primary endpoint are unchanged from [MOBILITY-TRIAL-DESIGN.md](MOBILITY-TRIAL-DESIGN.md): ca-9, one grazer founder, horizon 180, ten fixed seeds, and the paired 2×2 founder-mobility (64/192) × food (scarce/rich) comparison. The engine version is fixed as the literal `lifepot-ca-9`; it does not follow a mutable current-version constant. Matched-control checks remain in `src/game/mobility-trial.test.ts`.

**Additional accounting amendment:** an opt-in native observer now captures each grazer's cost at the engine debit site. It does not change simulation rules or RNG. The observer records moving and stationary organisms, including IDs that die in the same step. It separates gross modeled movement cost, non-movement cost, total gross cost, and energy delta at debit; it also records energy before debit, feeding gain, modeled post-cost energy, upper-capped energy, and energy after death handling. Gross cost is not reported as energy spent/net energy loss or as transfers. No trajectory is reconstructed from surviving-ID matches.

## Measured results

Two full executions produced byte-identical JSON for all 40 seed-condition records. All 40 reached generation 180 and survived; all endpoint counts below exclude the founder.

| Founder mobility | Food | Mean descendants at 180 | Mean direct founder births | Mean lifetime births | Mean movement steps | Mean gross movement debit | Mean gross total debit | Mean energy delta at debit |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 64 | scarce | 1,110.3 | 11.7 | 1,375.4 | 43,564.3 | 87,149.9625 | 313,425.3817 | 49,127.6583 |
| 192 | scarce | 967.1 | 11.8 | 1,381.5 | 44,513.4 | 44,548.7250 | 335,901.4228 | 26,040.1772 |
| 64 | rich | 2,407.0 | 8.4 | 2,407.0 | 207.3 | 414.6938 | 190,351.9038 | 533,156.0434 |
| 192 | rich | 2,374.1 | 8.4 | 2,374.1 | 221.0 | 221.1438 | 255,383.0846 | 479,328.9506 |

All ten paired rich-minus-scarce descendant contrasts were positive at both mobility levels. Under scarce food, high-minus-low mobility descendants were lower for all ten seeds; under rich food, lower for eight and higher for two. These are descriptive paired outcomes, not causal estimates or significance tests. Exact results and cost totals are in [`mobility-trial-results.json`](mobility-trial-results.json); the runner's measured JSON records retain each seed-condition result.

The native observer recorded **5,667,018** grazer debit events: **885,060** moving, **4,781,958** stationary, and **6,804** matched to same-step death events. Of these events, **379,153** had energy reduced by the upper cap and **6,804** were followed by the zero clamp on death. This verifies positive movement, stationary-cost, upper-cap, and same-step-death controls at the accounting site. Energy deltas are not gross cost: feeding gain is credited, the upper cap can discard energy, death handling may clamp energy to zero, and reproduction transfers happen afterward.

## Interpretation and limitations

No adaptation, selection, evolutionary benefit, or general claim about mobility is inferred. Founder mobility is the treatment; descendants inherit under normal mutation, including mobility mutation. Both nonzero grazer mobility levels use the same neighboring cells. Higher mobility raises upkeep and lowers the charge per move; descendants can mutate. Food also directly changes resource cap/growth. Ten deterministic seeds and this one-founder fixed-rule setting support only this bounded descriptive comparison. Mutation is not disabled or isolated. Birth events and the generation-180 endpoint do not establish lifetime reproductive success beyond the horizon.

The observer runs only when explicitly supplied to `stepSimulation`; an exact observed-versus-bare deterministic test passed through the same simulation steps, asserting full state and RNG equality plus positive moving, stationary, and same-step-death records. A separate test calls the production summarizer directly. These are tests, not hardcoded parity claims in result output.

## Reproduction

From the repository root, run the two commands below into separate output directories and compare their `mobility-trial.json` files byte-for-byte:

```sh
node research/run-mobility-trial.mjs research-output/mobility-trial-run-1
node research/run-mobility-trial.mjs research-output/mobility-trial-run-2
```
