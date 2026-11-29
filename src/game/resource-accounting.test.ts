import { describe, expect, it } from "vitest";
import { createSimulation, snapshotSimulation, stepSimulation, resourceCap, type OrganismSeed, type ResourceStepAccounting } from "./world";
import { defaultConfig } from "./setup";

const grazer: OrganismSeed = {
  x: 10, y: 10, guild: "prey", ruleSpecies: 1, energy: 120, lineage: 1,
  species: 1, generation: 0, strategy: "efficient_grazing", traits: [128, 128, 0, 128, 128],
};

describe("selected-cell prospective resource accounting", () => {
  it("reports actual category writes and reconciles caps without changing the step", () => {
    const config = defaultConfig();
    config.environment.abundance = "rich";
    const initial = createSimulation({ seed: 42, config, initialPopulation: [grazer] });
    const cell = 10 + 10 * 50;
    initial.resources[cell] = resourceCap(config) - 1;
    const without = stepSimulation(structuredClone(initial));
    const reports: ResourceStepAccounting[] = [];
    const withObserver = stepSimulation(structuredClone(initial), undefined, [], undefined, {
      cell,
      observe: (report) => reports.push(report),
    });
    expect(snapshotSimulation(withObserver)).toEqual(snapshotSimulation(without));
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ cell, generation: 1, before: resourceCap(config) - 1, after: withObserver.resources[cell], reconciled: true });
    expect(reports[0].categories.regrowth).toBeGreaterThan(0);
    expect(reports[0].cappedStockRemoval).toBe(0);
    expect(reports[0].unrealizedGrowth).toBeGreaterThanOrEqual(0);
    expect(reports[0].netWrites).toBe(reports[0].categories.regrowth + reports[0].categories.basalConsumption - reports[0].cappedStockRemoval);
    expect(reports[0].before + reports[0].netWrites).toBe(reports[0].after);
  });

  it("counts basal consumption on a real feeding cell", () => {
    const config = defaultConfig();
    const initial = createSimulation({ seed: 5, config, initialPopulation: [grazer] });
    const cell = 10 + 10 * 50;
    initial.resources[cell] = 30;
    const reports: ResourceStepAccounting[] = [];
    const result = stepSimulation(initial, undefined, [], undefined, { cell, observe: (report) => reports.push(report) });
    expect(reports).toHaveLength(1);
    expect(reports[0].categories.regrowth).toBeGreaterThan(0);
    expect(reports[0].categories.basalConsumption).toBeLessThan(0);
    expect(result.events.some((event) => event.kind === "feeding" && event.source === "resource" && event.at === cell)).toBe(true);
    expect(reports[0].reconciled).toBe(true);
  });

  it("separates excess stock removal from discarded growth for valid over-cap overrides", () => {
    const config = defaultConfig();
    config.environment.abundance = "scarce";
    const initial = createSimulation({ seed: 12, config, initialPopulation: [grazer] });
    const cell = 1 + 1 * 50;
    initial.resources[cell] = 255;
    const baseline = stepSimulation(structuredClone(initial));
    const reports: ResourceStepAccounting[] = [];
    const observed = stepSimulation(structuredClone(initial), undefined, [], undefined, { cell, observe: (report) => reports.push(report) });
    expect(snapshotSimulation(observed)).toEqual(snapshotSimulation(baseline));
    expect(reports[0]).toMatchObject({ before: 255, after: resourceCap(config), cappedStockRemoval: 255 - resourceCap(config), categories: { regrowth: 0, basalConsumption: 0 }, reconciled: true });
    expect(reports[0].unrealizedGrowth).toBeGreaterThan(0);
    expect(reports[0].before + reports[0].netWrites).toBe(reports[0].after);
  });

  it("treats exactly-at-cap growth as unrealized, not removed stock", () => {
    const config = defaultConfig();
    config.environment.abundance = "scarce";
    const initial = createSimulation({ seed: 12, config, initialPopulation: [grazer] });
    const cell = 1 + 1 * 50;
    initial.resources[cell] = resourceCap(config);
    const reports: ResourceStepAccounting[] = [];
    const result = stepSimulation(initial, undefined, [], undefined, { cell, observe: (report) => reports.push(report) });
    expect(reports[0]).toMatchObject({ before: resourceCap(config), after: resourceCap(config), cappedStockRemoval: 0, categories: { regrowth: 0, basalConsumption: 0 }, reconciled: true });
    expect(reports[0].unrealizedGrowth).toBeGreaterThan(0);
    expect(result.resources[cell]).toBe(resourceCap(config));
  });

  it("reports regrowth from zero stock without attributing feeding", () => {
    const config = defaultConfig();
    const initial = createSimulation({ seed: 8, config, initialPopulation: [grazer] });
    const cell = 0;
    initial.resources[cell] = 0;
    const reports: ResourceStepAccounting[] = [];
    stepSimulation(initial, undefined, [], undefined, { cell, observe: (report) => reports.push(report) });
    expect(reports[0].before).toBe(0);
    expect(reports[0].categories.regrowth).toBeGreaterThan(0);
    expect(reports[0].categories.basalConsumption).toBe(0);
    expect(reports[0].reconciled).toBe(true);
  });
});
