import { createSimulation, type SimulationState } from "./world";
import { defaultConfig } from "./setup";

export const MOBILITY_TRIAL_SEEDS = [11, 29, 47, 83, 101, 137, 173, 211, 251, 307] as const;
export const MOBILITY_TRIAL_HORIZON = 180;
export type MobilityLevel = 64 | 192;
export type TrialFood = "scarce" | "rich";

/** Create a generation-zero, one-grazer-founder fixed-rule treatment state. */
export function makeMobilityTrial(seed: number, mobility: MobilityLevel, food: TrialFood): SimulationState {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) throw new RangeError("seed must be an unsigned 32-bit integer");
  if (mobility !== 64 && mobility !== 192) throw new RangeError("mobility must be 64 or 192");
  if (food !== "scarce" && food !== "rich") throw new RangeError("food must be scarce or rich");
  const config = defaultConfig();
  config.environment.abundance = food;
  const x = seed % 50;
  const y = Math.floor(seed / 50) % 50;
  return createSimulation({
    seed,
    config,
    engineVersion: "lifepot-ca-9",
    fixedHabitat: { version: 1, observationLimit: MOBILITY_TRIAL_HORIZON },
    initialPopulation: [{
      x, y, guild: "prey", ruleSpecies: 1, energy: 112, lineage: 1, species: 1, generation: 0,
      strategy: config.founders.preyStrategy,
      traits: [128, 128, mobility, 128, 128],
    }],
  });
}
