import { makeMobilityTrial, MOBILITY_TRIAL_HORIZON, MOBILITY_TRIAL_SEEDS } from "../src/game/mobility-trial";
import { stepSimulation } from "../src/game/world";
import type { GrazerCostAccounting, SimulationState } from "../src/game/world";
import { summarizeMobilityTrial, type TrialRun } from "./mobility-trial-summary";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

type Mobility = 64 | 192;
type Food = "scarce" | "rich";
type TrialEvent = SimulationState["events"][number];
const mobilities: Mobility[] = [64, 192];
const foods: Food[] = ["scarce", "rich"];
const outputDir = resolve(process.argv[2] ?? "research-output/mobility-trial");
function compact(state: SimulationState) {
  return {
    descendants: [...state.organismGeneration].reduce((n, gen, i) => n + Number(Boolean(state.occupied[i] && gen > 0)), 0),
  };
}
async function run(seed: number, mobility: Mobility, food: Food): Promise<TrialRun> {
  let state = makeMobilityTrial(seed, mobility, food);
  const founderId = state.organismId.find((id) => id > 0)!;
  const births = new Set<number>();
  const directFounderBirths = new Set<number>();
  const costs: GrazerCostAccounting[] = [];
  const deathCostIds = new Set<string>();
  let movementSteps = 0;
  while (state.generation < MOBILITY_TRIAL_HORIZON && state.outcome === "running") {
    const stepCosts: GrazerCostAccounting[] = [];
    const next = stepSimulation(state, undefined, [], undefined, undefined, (cost) => stepCosts.push(cost));
    const deathsThisStep = new Set<number>();
    for (const event of next.events as TrialEvent[]) {
      if (event.kind === "birth") {
        births.add(event.organismId);
        if (event.parentId === founderId) directFounderBirths.add(event.organismId);
      }
      if (event.kind === "death") deathsThisStep.add(event.organismId);
    }
    for (const cost of stepCosts) {
      costs.push(cost);
      if (cost.moved) movementSteps++;
      if (deathsThisStep.has(cost.organismId)) deathCostIds.add(`${cost.generation}:${cost.organismId}`);
    }
    state = next;
  }
  const extinctBeforeHorizon = state.outcome === "extinct" && state.generation < MOBILITY_TRIAL_HORIZON;
  const capEpsilon = 1e-7;
  return {
    seed, mobility, food, generation: state.generation, outcome: state.outcome,
    extinctBeforeHorizon, livingDescendantsAt180: extinctBeforeHorizon ? 0 : compact(state).descendants,
    directFounderBirths: directFounderBirths.size, lifetimeBirths: births.size, movementSteps,
    observedGrazerCosts: {
      observations: costs.length,
      movingIds: costs.filter((cost) => cost.moved).length,
      stationaryIds: costs.filter((cost) => !cost.moved).length,
      deathIds: deathCostIds.size,
      grossMovementDebit: costs.reduce((sum, cost) => sum + cost.movementCost, 0),
      grossNonMovementDebit: costs.reduce((sum, cost) => sum + cost.nonMovementCost, 0),
      grossTotalDebit: costs.reduce((sum, cost) => sum + cost.grossCost, 0),
      energyDeltaAtDebit: costs.reduce((sum, cost) => sum + cost.energyDeltaAtDebit, 0),
      upperCapAffected: costs.filter((cost) => cost.energyAfterGrossCost > cost.energyAfterUpperCap + capEpsilon).length,
      lowerClampAffected: costs.filter((cost) => cost.lowerClampAffected).length,
    },
  };
}

await mkdir(outputDir, { recursive: true });
const runs: TrialRun[] = [];
for (const seed of MOBILITY_TRIAL_SEEDS) for (const mobility of mobilities) for (const food of foods) runs.push(await run(seed, mobility, food));
const summary = {
  ...summarizeMobilityTrial(runs),
  seeds: MOBILITY_TRIAL_SEEDS,
  treatmentLevels: { mobility: mobilities, food: foods },
  positiveControls: {
    observedMovementRecords: runs.reduce((sum, run) => sum + run.observedGrazerCosts.movingIds, 0),
    observedStationaryRecords: runs.reduce((sum, run) => sum + run.observedGrazerCosts.stationaryIds, 0),
    observedSameStepDeathRecords: runs.reduce((sum, run) => sum + run.observedGrazerCosts.deathIds, 0),
  },
};
await writeFile(resolve(outputDir, "mobility-trial-results.json"), JSON.stringify(summary, null, 2) + "\n");
await writeFile(resolve(outputDir, "mobility-trial.json"), JSON.stringify(summary, null, 2) + "\n");
console.log(JSON.stringify({ outputDir, runCount: runs.length, totals: summary.totals, positiveControls: summary.positiveControls }));
