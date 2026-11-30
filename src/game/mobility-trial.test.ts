import { describe, expect, it } from "vitest";
import { makeMobilityTrial } from "./mobility-trial";

describe("mobility trial factory", () => {
  it("starts at generation zero with one founder and a 180-generation observation limit", () => {
    const state = makeMobilityTrial(11, 64, "scarce");
    expect(state.generation).toBe(0);
    expect(state.engineVersion).toBe("lifepot-ca-9");
    expect(state.fixedHabitat).toEqual({ version: 1, observationLimit: 180 });
    expect([...state.guild].filter(Boolean)).toHaveLength(1);
    expect(state.guild[state.organismId.findIndex(Boolean)]).toBe(1);
    expect(state.traits[state.organismId.findIndex(Boolean) * 5 + 2]).toBe(64);
  });

  it("changes only declared treatment inputs within each matched seed pair", () => {
    const lowScarce = makeMobilityTrial(83, 64, "scarce");
    const highScarce = makeMobilityTrial(83, 192, "scarce");
    const lowRich = makeMobilityTrial(83, 64, "rich");
    const highRich = makeMobilityTrial(83, 192, "rich");
    const founder = lowScarce.organismId.findIndex(Boolean);
    for (const comparison of [highScarce, lowRich, highRich]) {
      expect(comparison.organismId).toEqual(lowScarce.organismId);
      expect(comparison.parentId).toEqual(lowScarce.parentId);
      expect(comparison.guild).toEqual(lowScarce.guild);
      expect(comparison.ruleSpecies).toEqual(lowScarce.ruleSpecies);
      expect(comparison.occupied).toEqual(lowScarce.occupied);
      expect(comparison.organismGeneration).toEqual(lowScarce.organismGeneration);
      expect(comparison.species.filter((_, i) => i !== founder)).toEqual(lowScarce.species.filter((_, i) => i !== founder));
      expect(comparison.age).toEqual(lowScarce.age);
      expect(comparison.energy).toEqual(lowScarce.energy);
      expect(comparison.lineage).toEqual(lowScarce.lineage);
      expect(comparison.strategy).toEqual(lowScarce.strategy);
      expect(comparison.hazards).toEqual(lowScarce.hazards);
      expect(comparison.config.rules).toEqual(lowScarce.config.rules);
      expect(comparison.config.fitness).toEqual(lowScarce.config.fitness);
      expect(comparison.config.founders).toEqual(lowScarce.config.founders);
      expect(comparison.config.environment).toEqual({ ...lowScarce.config.environment, abundance: comparison === lowRich || comparison === highRich ? "rich" : "scarce" });
      expect(comparison.rngState).toBe(lowScarce.rngState);
      expect(comparison.seed).toBe(lowScarce.seed);
      expect(comparison.traits.filter((_, i) => i % 5 !== 2)).toEqual(lowScarce.traits.filter((_, i) => i % 5 !== 2));
      expect(comparison.traits[founder * 5 + 2]).toBe(comparison === highScarce || comparison === highRich ? 192 : 64);
      expect(comparison.config.environment.abundance).toBe(comparison === lowRich || comparison === highRich ? "rich" : "scarce");
    }
    expect(lowScarce.resources).not.toEqual(lowRich.resources);
    expect(lowScarce.config.rules).toEqual(lowRich.config.rules);
  });

  it("reconstructs identical states without consuming or changing RNG", () => {
    const a = makeMobilityTrial(307, 192, "rich");
    const b = makeMobilityTrial(307, 192, "rich");
    for (const key of ["organismId", "guild", "energy", "traits", "resources", "hazards"] as const) expect(a[key]).toEqual(b[key]);
    expect(a.rngState).toBe(b.rngState);
    expect(a.rngState).toBe(a.rngState >>> 0);
  });
});
