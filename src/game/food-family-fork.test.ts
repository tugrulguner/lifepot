import { describe, expect, it } from "vitest";
import { createSimulation, resourceCap, snapshotSimulation, stepSimulation, type OrganismSeed } from "./world";
import { defaultConfig } from "./setup";
import { startFoodFamilyFork, stepFoodFamilyFork } from "./food-family-fork";

const grazer: OrganismSeed = {
  x: 49, y: 0, guild: "prey", ruleSpecies: 1, energy: 120, lineage: 1,
  species: 1, generation: 0, strategy: "efficient_grazing", traits: [128, 128, 128, 128, 128],
};
function habitat(limit = 30) {
  const config = defaultConfig();
  config.environment.abundance = "scarce";
  return createSimulation({ seed: 23, config, fixedHabitat: { version: 1, observationLimit: limit }, initialPopulation: [grazer] });
}

describe("deterministic food-family fork", () => {
  it("clones independent arms, wraps the fixed patch, and feeds before one native step", () => {
    const origin = habitat();
    const original = structuredClone(origin);
    const founder = origin.organismId.find(Boolean)!;
    const fork = startFoodFamilyFork(origin, founder);
    expect(origin).toEqual(original);
    expect(fork.patch).toHaveLength(9);
    expect(new Set(fork.patch)).toEqual(new Set([2498, 2499, 2450, 48, 49, 0, 98, 99, 50]));
    expect(fork.unchanged.world).not.toBe(origin);
    expect(fork.fed.world).not.toBe(origin);
    expect(fork.fed.world).not.toBe(fork.unchanged.world);
    expect(fork.fed.world.resources).not.toBe(fork.unchanged.world.resources);
    for (const key of Object.keys(origin) as (keyof typeof origin)[]) {
      const source = origin[key];
      if (source && typeof source === "object") {
        expect(fork.unchanged.world[key]).not.toBe(source);
        expect(fork.fed.world[key]).not.toBe(source);
        expect(fork.fed.world[key]).not.toBe(fork.unchanged.world[key]);
      }
    }
    const expectedFed = structuredClone(fork.fed.world);
    for (const cell of fork.patch) expectedFed.resources[cell] = Math.min(resourceCap(origin.config), expectedFed.resources[cell] + 4);
    const expectedControl = stepSimulation(structuredClone(fork.unchanged.world));
    const expectedTreatment = stepSimulation(expectedFed);
    const next = stepFoodFamilyFork(fork);
    expect(snapshotSimulation(next.unchanged.world)).toEqual(snapshotSimulation(expectedControl));
    expect(snapshotSimulation(next.fed.world)).toEqual(snapshotSimulation(expectedTreatment));
    expect(next.elapsed).toBe(1);
    expect(next.unchanged.world.generation).toBe(next.fed.world.generation);
    expect(next.fed.addedFood).toBeGreaterThan(0);
    expect(next.fed.patchFood).toBe(next.patch.reduce((sum, cell) => sum + next.fed.world.resources[cell], 0));
    expect(origin).toEqual(original);
  });

  it("preserves a nonzero checkpoint and exactly matches both native control transitions", () => {
    let checkpoint = habitat();
    checkpoint = stepSimulation(checkpoint);
    checkpoint = stepSimulation(checkpoint);
    const original = structuredClone(checkpoint);
    const founder = checkpoint.organismId.find(Boolean)!;
    const fork = startFoodFamilyFork(checkpoint, founder);
    expect(fork.originGeneration).toBe(2);
    expect(fork.unchanged.world.rngState).toBe(checkpoint.rngState);
    expect(fork.fed.world.rngState).toBe(checkpoint.rngState);
    let result = fork;
    for (let n = 0; n < 2; n++) result = stepFoodFamilyFork(result);
    let expectedControl = structuredClone(fork.unchanged.world);
    let expectedFed = structuredClone(fork.fed.world);
    for (let n = 0; n < 2; n++) {
      expectedControl = stepSimulation(expectedControl);
      if (n < 2) {
        const cap = resourceCap(expectedFed.config);
        for (const cell of fork.patch) expectedFed.resources[cell] = Math.min(cap, expectedFed.resources[cell] + 4);
      }
      expectedFed = stepSimulation(expectedFed);
    }
    expect(snapshotSimulation(result.unchanged.world)).toEqual(snapshotSimulation(expectedControl));
    expect(snapshotSimulation(result.fed.world)).toEqual(snapshotSimulation(expectedFed));
    expect(checkpoint).toEqual(original);
  });

  it("caps each addition, never credits rejected units, and does not intervene after pulse six", () => {
    const origin = habitat(40);
    const founder = origin.organismId.find(Boolean)!;
    const setup = startFoodFamilyFork(origin, founder);
    const cap = resourceCap(origin.config);
    setup.fed.world.resources[setup.patch[0]] = cap - 2;
    setup.fed.world.resources[setup.patch[1]] = cap;
    setup.fed.world.resources[setup.patch[2]] = cap + 7;
    expect(setup.fed.world.resources[setup.patch[2]]).toBe(cap + 7);
    const expectedFirstAddition = setup.patch.reduce((sum, cell) => sum + Math.max(0, Math.min(4, cap - setup.fed.world.resources[cell])), 0);
    let fork = stepFoodFamilyFork(setup);
    expect(fork.fed.addedFood).toBe(expectedFirstAddition);
    for (let n = 1; n < 6 && !fork.done; n++) fork = stepFoodFamilyFork(fork);
    expect(fork.elapsed).toBe(6);
    const appliedAtSix = fork.fed.addedFood;
    while (fork.elapsed < 9 && !fork.done) fork = stepFoodFamilyFork(fork);
    expect(fork.fed.addedFood).toBe(appliedAtSix);
  });

  it("stops at the source observation limit with matched arm generations", () => {
    const origin = habitat(3);
    const founder = origin.organismId.find(Boolean)!;
    let fork = startFoodFamilyFork(origin, founder);
    while (!fork.done) fork = stepFoodFamilyFork(fork);
    expect(fork.elapsed).toBe(3);
    expect(fork.unchanged.world.generation).toBe(3);
    expect(fork.fed.world.generation).toBe(3);
    expect(fork.unchanged.world.generation).toBe(fork.fed.world.generation);
    expect(fork.unchanged.world.outcome).not.toBe("running");
    expect(fork.fed.world.outcome).not.toBe("running");
  });

  it("keeps a zero-effect fork identical and rejects ineligible selections", () => {
    const origin = habitat();
    const founder = origin.organismId.find(Boolean)!;
    const fork = startFoodFamilyFork(origin, founder);
    for (const cell of fork.patch) {
      fork.fed.world.resources[cell] = resourceCap(origin.config);
      fork.unchanged.world.resources[cell] = resourceCap(origin.config);
    }
    let noEffect = { ...fork, fed: { ...fork.fed, addedFood: 0, patchFood: fork.patch.reduce((sum, cell) => sum + fork.fed.world.resources[cell], 0) }, unchanged: { ...fork.unchanged, patchFood: fork.patch.reduce((sum, cell) => sum + fork.unchanged.world.resources[cell], 0) } };
    noEffect = stepFoodFamilyFork(noEffect);
    expect(noEffect.fed.addedFood).toBe(0);
    expect(snapshotSimulation(noEffect.fed.world)).toEqual(snapshotSimulation(noEffect.unchanged.world));
    expect(() => startFoodFamilyFork(origin, 0)).toThrow(/living grazer/);
    expect(() => startFoodFamilyFork({ ...origin, fixedHabitat: undefined }, founder)).toThrow(/fixed habitat/);
    expect(() => startFoodFamilyFork({ ...origin, outcome: "extinct" }, founder)).toThrow(/running/);
  });

  it("counts only descendant births whose branch-local parent is already in the family", () => {
    const config = defaultConfig();
    config.environment.abundance = "rich";
    config.fitness.replicate = 1;
    const highEnergy = { ...grazer, x: 10, y: 10, energy: 255 };
    const origin = createSimulation({ seed: 5, config, fixedHabitat: { version: 1, observationLimit: 25 }, initialPopulation: [highEnergy] });
    const founder = origin.organismId.find(Boolean)!;
    origin.events.push({ kind: "birth", generation: 0, organismId: 999, parentId: founder, at: 0, energy: 1 });
    origin.stats.births = 1;
    const start = startFoodFamilyFork(origin, founder);
    expect(start.fed.births).toBe(0);
    let fork = start;
    while (!fork.done) fork = stepFoodFamilyFork(fork);
    expect(fork.elapsed).toBe(18);
    const familyEvents = fork.fed.world.events.filter((event) => event.kind === "birth" && event.parentId !== undefined && fork.fed.familyIds.has(event.parentId));
    expect(fork.fed.births).toBeGreaterThan(0);
    expect(fork.fed.births).toBe(fork.fed.familyIds.size - 1);
    expect(fork.fed.livingDescendants).toBe(fork.fed.world.organismId.reduce((count, id, cell) => count + Number(Boolean(fork.fed.world.guild[cell]) && id !== founder && fork.fed.familyIds.has(id)), 0));
    expect(familyEvents.every((event) => fork.fed.familyIds.has(event.organismId))).toBe(true);
  });

  it("stops both arms together at extinction and performs no later native step", () => {
    const config = defaultConfig();
    config.environment.abundance = "scarce";
    const fragile = { ...grazer, x: 20, y: 20, energy: 1 };
    const origin = createSimulation({ seed: 8, config, fixedHabitat: { version: 1, observationLimit: 60 }, initialPopulation: [fragile] });
    origin.resources.fill(0);
    const founder = origin.organismId.find(Boolean)!;
    let fork = startFoodFamilyFork(origin, founder);
    while (!fork.done) fork = stepFoodFamilyFork(fork);
    expect(fork.elapsed).toBe(1);
    expect(fork.unchanged.world.generation).toBe(fork.fed.world.generation);
    expect([fork.unchanged.world.outcome, fork.fed.world.outcome]).toContain("extinct");
    for (const arm of [fork.unchanged, fork.fed]) {
      const alive = new Set(arm.world.organismId.filter((id, at) => id > 0 && arm.world.occupied[at] === 1));
      expect([...arm.familyIds].every(id => alive.has(id))).toBe(true);
    }
    const stopped = stepFoodFamilyFork(fork);
    expect(stopped).toBe(fork);
    expect(stopped.elapsed).toBe(1);
  });
});
