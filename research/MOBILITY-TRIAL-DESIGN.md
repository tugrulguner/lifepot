# Founder-mobility × food paired trial — preregistered design

## Question and scope

Descriptive, deterministic comparison of one founder grazer with mobility trait 64 versus 192 under scarce versus rich resource availability. This is a founder-treatment trial, not an adaptation or selection experiment. The frozen factory contract is `makeMobilityTrial(seed: number, mobility: 64 | 192, food: 'scarce' | 'rich'): SimulationState`: initial generation 0, fixed-habitat observation limit 180, engine `lifepot-ca-9`. No engine mechanics/rules are to change for the trial.

## Design

A paired 2×2 factorial: mobility ∈ {64,192} × food ∈ {scarce,rich}, applied to each of the ten existing seeds `[11,29,47,83,101,137,173,211,251,307]`. Each seed's four states share all state/config inputs except the declared founder mobility trait and resource abundance/cap/resource field generated from that abundance; the initial founder coordinates, energy, lineage, rule slot, generation, other four traits, hazards, random seed and RNG initialization are identical. Each condition starts with exactly one grazer founder. Every seed-condition runs independently to generation 180 or extinction, whichever comes first; retain zero outcomes after extinction.

Matched-control checks compare every non-treatment config field, population identity/location/energy/strategy/rule fields, non-mobility traits, hazards, RNG seed/state, and fixed horizon. The engine-derived ca-9 `species` phenotype code for the founder may differ because it is computed from all founder traits; it represents the declared mobility change, not an independent treatment. The only independently changed inputs are mobility and abundance-driven resource/config fields.

## Outcomes and observer parity

Primary endpoint per seed-condition: living descendant count at generation 180 (organism generation > 0; exclude founder); if extinct before 180, record zero and actual terminal generation/outcome. Secondary endpoints remain direct birth events (offspring directly born to founder), lifetime births (unique observed birth-event IDs), movement steps, deaths, and movement-related cost accounting. Direct founder births remain separate from total observed births.

The original endpoint set and treatments were not changed. **Accounting amendment (added after the original design was frozen):** add an opt-in native grazer cost observer exactly at the cost/debit site. The observer records each grazer's gross modeled debit, movement and non-movement components, feeding gain, energy before debit, energy after modeled cost, energy after the upper cap, debit-site energy delta, and energy after same-step death handling. It includes moving and stationary grazers and IDs that die in that step. Gross cost is not net energy loss or energy transferred: gains, upper caps, and the subsequent death zero-clamp affect the energy trajectory; reproduction transfers happen afterward. This is additional accounting only; it adds no rules, random draws, or treatment changes.

A deterministic positive-control test verifies moving, stationary, and same-step-death records and exact state/RNG equality between observed and bare steps. The test exercises the actual native hook and the production study summarizer; no runtime parity assertions are hardcoded in output. No movement or cost is inferred by matching living IDs after a step.

## Analysis and interpretation

Report all forty seed-condition observations and paired per-seed contrasts. Show direct/lifetime births separately from generation-180 descendants and native cost components. Preserve zeros and null results. No significance or generalization claim from ten fixed seeds. Both nonzero grazer mobility levels use the same neighboring cells. Higher mobility raises upkeep and lowers the charge per move; descendants can mutate. Inheritance can mutate mobility under normal birth mechanics, in either direction. Thus descendant mobility differences do not establish adaptation, and founder-only treatment comparisons do not establish natural selection or causal benefit. Food availability has direct resource capacity and growth effects. Results apply only to this fixed-rule, one-grazer-founder trial.

## Reproduction

From repo root:

```sh
node research/run-mobility-trial.mjs research-output/mobility-trial-run-1
node research/run-mobility-trial.mjs research-output/mobility-trial-run-2
```

Each run writes `mobility-trial.json` with forty measured records and aggregate accounting. Compare those files byte-for-byte for deterministic repeatability. Tests: `npx vitest run src/game/mobility-trial.test.ts src/game/mobility-trial-runner.test.ts`; full gates: `npm test`, `npm run typecheck`.
