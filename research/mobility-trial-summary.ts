export type TrialRun = {
  seed: number;
  mobility: 64 | 192;
  food: "scarce" | "rich";
  generation: number;
  outcome: string;
  extinctBeforeHorizon: boolean;
  livingDescendantsAt180: number;
  directFounderBirths: number;
  lifetimeBirths: number;
  movementSteps: number;
  observedGrazerCosts: {
    observations: number;
    movingIds: number;
    stationaryIds: number;
    deathIds: number;
    grossMovementDebit: number;
    grossNonMovementDebit: number;
    grossTotalDebit: number;
    energyDeltaAtDebit: number;
    upperCapAffected: number;
    lowerClampAffected: number;
  };
};

/** The single production summarizer used by both the runner and its tests. */
export function summarizeMobilityTrial(runs: TrialRun[]) {
  return {
    schemaVersion: 1,
    study: "founder-mobility-food-2x2",
    engineVersion: "lifepot-ca-9",
    horizon: 180,
    runCount: runs.length,
    results: runs.map((run) => ({
      seed: run.seed,
      mobility: run.mobility,
      food: run.food,
      livingDescendantsAt180: run.livingDescendantsAt180,
      generation: run.generation,
      outcome: run.outcome,
      extinctBeforeHorizon: run.extinctBeforeHorizon,
      directFounderBirths: run.directFounderBirths,
      lifetimeBirths: run.lifetimeBirths,
      movementSteps: run.movementSteps,
      observedGrazerCosts: run.observedGrazerCosts,
    })),
    totals: runs.reduce((total, run) => ({
      observedGrazerCostRecords: total.observedGrazerCostRecords + run.observedGrazerCosts.observations,
      movingGrazerCostRecords: total.movingGrazerCostRecords + run.observedGrazerCosts.movingIds,
      stationaryGrazerCostRecords: total.stationaryGrazerCostRecords + run.observedGrazerCosts.stationaryIds,
      sameStepDeathGrazerCostRecords: total.sameStepDeathGrazerCostRecords + run.observedGrazerCosts.deathIds,
      upperCapAffectedRecords: total.upperCapAffectedRecords + run.observedGrazerCosts.upperCapAffected,
      lowerClampAffectedRecords: total.lowerClampAffectedRecords + run.observedGrazerCosts.lowerClampAffected,
    }), { observedGrazerCostRecords: 0, movingGrazerCostRecords: 0, stationaryGrazerCostRecords: 0, sameStepDeathGrazerCostRecords: 0, upperCapAffectedRecords: 0, lowerClampAffectedRecords: 0 }),
    limitations: [
      "Founder treatment only; no adaptation or natural-selection inference.",
      "Both nonzero grazer mobility levels use the same neighboring cells. Higher mobility raises upkeep and lowers the charge per move; descendants can mutate.",
      "Native cost observations report gross modeled debit at the grazer debit site, separately from energy deltas and survival-death zero clamps; movement and non-movement components are both reported.",
      "The gross debit is not energy spent as net energy loss: feeding gain is credited, upper caps can discard energy, and reproduction transfers occur afterward.",
      "The observer records every grazer debit, including stationary grazers and those zero-clamped for same-step death.",
      "Lifetime births are unique emitted birth events observed to extinction or horizon; no unobserved later lifetime is implied.",
      "Direct founder births are counted by birth-event parent ID; descendants endpoint counts exclude the founder.",
      "The fixed ten seeds and one-founder fixed-rule setting are descriptive, not a representative sample or biological model.",
    ],
  };
}
