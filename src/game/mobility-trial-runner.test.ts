import { describe, expect, it } from "vitest";
import { makeMobilityTrial } from "./mobility-trial";
import { stepSimulation } from "./world";
import type { GrazerCostAccounting } from "./world";
import { summarizeMobilityTrial } from "../../research/mobility-trial-summary";

function observedStep(state: ReturnType<typeof makeMobilityTrial>) {
  const costs: GrazerCostAccounting[] = [];
  const next = stepSimulation(state, undefined, [], undefined, undefined, (cost) => costs.push(cost));
  return { next, costs };
}

describe("mobility trial native cost observer", () => {
  it("is opt-in, preserves exact simulation state/RNG, and records moving and stationary costs", () => {
    let observed = makeMobilityTrial(11, 192, "rich");
    let bare = makeMobilityTrial(11, 192, "rich");
    let records: GrazerCostAccounting[] = [];
    for (let generation = 0; generation < 24 && observed.outcome === "running"; generation++) {
      const result = observedStep(observed);
      observed = result.next;
      records = records.concat(result.costs);
      bare = stepSimulation(bare);
      expect(observed).toEqual(bare);
      expect(observed.rngState).toBe(bare.rngState);
    }
    expect(records.length).toBeGreaterThan(0);
    expect(records.some((record) => record.moved)).toBe(true);
    expect(records.some((record) => !record.moved)).toBe(true);
    for (const record of records) {
      expect(record.grossCost).toBeCloseTo(record.movementCost + record.nonMovementCost);
      expect(record.energyDeltaAtDebit).toBeCloseTo(record.energyAfterUpperCap - record.energyBefore);
      expect(record.energyAfterUpperCap).toBeLessThanOrEqual(255);
    }
  });

  it("observes the debit of a grazer that dies during that same step", () => {
    const state = makeMobilityTrial(11, 64, "scarce");
    const cell = state.organismId.findIndex((id) => id > 0);
    state.energy[cell] = 1;
    state.resources.fill(0);
    const { next, costs } = observedStep(state);
    const death = next.events.find((event) => event.kind === "death");
    expect(death?.organismId).toBe(state.organismId[cell]);
    const deathCost = costs.find((record) => record.organismId === death?.organismId);
    expect(deathCost).toBeDefined();
    expect(deathCost?.grossCost).toBeGreaterThan(0);
    expect(deathCost?.deathHandled).toBe(true);
    expect(deathCost?.energyAfterDeathHandling).toBe(0);
    expect(deathCost?.lowerClampAffected).toBe(true);
  });

  it("accounts for upper energy caps separately from gross debit and energy delta", () => {
    const state = makeMobilityTrial(11, 64, "rich");
    const cell = state.organismId.findIndex((id) => id > 0);
    state.energy[cell] = 255;
    const { costs } = observedStep(state);
    const record = costs.find((cost) => cost.organismId === state.organismId[cell]);
    expect(record).toBeDefined();
    expect(record?.energyAfterGrossCost).toBeGreaterThan(255);
    expect(record?.energyAfterUpperCap).toBe(255);
    expect(record?.grossCost).toBeGreaterThan(0);
    expect(record?.energyDeltaAtDebit).not.toBe(-record!.grossCost);
  });

  it("tests the production study summarizer and preserves stable result keys", () => {
    const summary = summarizeMobilityTrial([{
      seed: 11, mobility: 64, food: "scarce", generation: 180, outcome: "surviving",
      extinctBeforeHorizon: false, livingDescendantsAt180: 3, directFounderBirths: 2, lifetimeBirths: 4,
      movementSteps: 5,
      observedGrazerCosts: {
        observations: 9, movingIds: 5, stationaryIds: 4, deathIds: 1,
        grossMovementDebit: 5, grossNonMovementDebit: 45, grossTotalDebit: 50,
        energyDeltaAtDebit: -20, upperCapAffected: 2, lowerClampAffected: 1,
      },
    }]);
    expect(Object.keys(summary.results[0]).slice(0, 4)).toEqual(["seed", "mobility", "food", "livingDescendantsAt180"]);
    expect(summary.totals).toEqual({
      observedGrazerCostRecords: 9, movingGrazerCostRecords: 5,
      stationaryGrazerCostRecords: 4, sameStepDeathGrazerCostRecords: 1,
      upperCapAffectedRecords: 2, lowerClampAffectedRecords: 1,
    });
    expect(summary.limitations.join(" ")).toContain("not energy spent as net energy loss");
  });
});
