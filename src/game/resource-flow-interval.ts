import type { ResourceStepAccounting } from "./world";

export type ResourceFlowInterval = {
  cell: number;
  fromGeneration: number;
  toGeneration: number;
  before: number;
  after: number;
  regrowth: number;
  basalConsumption: number;
  cappedStockRemoval: number;
  netWrites: number;
  reconciled: boolean;
};

/** Keep only O(1) selected-cell totals; gaps or inconsistent endpoints restart the interval. */
export function accumulateResourceFlow(
  previous: ResourceFlowInterval | null,
  step: ResourceStepAccounting,
): ResourceFlowInterval {
  if (
    previous && previous.cell === step.cell &&
    previous.toGeneration + 1 === step.generation &&
    previous.after === step.before && previous.reconciled && step.reconciled
  ) {
    return {
      cell: step.cell,
      fromGeneration: previous.fromGeneration,
      toGeneration: step.generation,
      before: previous.before,
      after: step.after,
      regrowth: previous.regrowth + step.categories.regrowth,
      basalConsumption: previous.basalConsumption + step.categories.basalConsumption,
      cappedStockRemoval: previous.cappedStockRemoval + step.cappedStockRemoval,
      netWrites: previous.netWrites + step.netWrites,
      reconciled: Math.abs(previous.before + previous.netWrites + step.netWrites - step.after) < 1e-6,
    };
  }
  return {
    cell: step.cell,
    fromGeneration: step.generation,
    toGeneration: step.generation,
    before: step.before,
    after: step.after,
    regrowth: step.categories.regrowth,
    basalConsumption: step.categories.basalConsumption,
    cappedStockRemoval: step.cappedStockRemoval,
    netWrites: step.netWrites,
    reconciled: step.reconciled && Math.abs(step.before + step.netWrites - step.after) < 1e-6,
  };
}
