import { GRID_SIZE, getSimulationObservationLimit, indexOf, resourceCap, stepSimulation, type SimulationState } from './world';

/** Each arm is independent; offspring counts start with the focal grazer at the fork. */
export type FoodForkArm = { world: SimulationState; familyIds: ReadonlySet<number>; births: number; livingDescendants: number; patchFood: number; addedFood: number };
export type FoodFamilyFork = { originGeneration: number; founderId: number; center: number; patch: readonly number[]; elapsed: number; done: boolean; unchanged: FoodForkArm; fed: FoodForkArm };

const MAX_TRANSITIONS = 18;
const PULSE_TRANSITIONS = 6;
const FOOD_PER_CELL = 4;

function makePatch(center: number): number[] {
  const x = center % GRID_SIZE;
  const y = Math.floor(center / GRID_SIZE);
  const patch: number[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) patch.push(indexOf(x + dx, y + dy));
  return patch;
}

function patchFood(world: SimulationState, patch: readonly number[]): number {
  return patch.reduce((sum, cell) => sum + world.resources[cell], 0);
}

function arm(world: SimulationState, familyIds: Set<number>, founderId: number, patch: readonly number[], births: number, addedFood: number): FoodForkArm {
  const living = new Set<number>();
  for (let i = 0; i < world.organismId.length; i++) {
    const id = world.organismId[i];
    if (world.occupied[i] && familyIds.has(id)) living.add(id);
  }
  return { world, familyIds: living, births, livingDescendants: living.size - Number(living.has(founderId)), patchFood: patchFood(world, patch), addedFood };
}

export function startFoodFamilyFork(world: SimulationState, founderId: number, fixedPolicy?: "fixed"): FoodFamilyFork {
  if (world.outcome !== 'running') throw new Error('Food fork requires a running habitat');
  // Ordinary fixed play has no persistence metadata. The caller owns policy and replay provenance.
  if ((!world.fixedHabitat && fixedPolicy !== 'fixed') || world.activeRuleChange || world.appliedRuleChanges.length || world.maintainedRuleChanges.length) throw new Error('Food fork requires a fixed habitat');
  const founderCell = world.organismId.findIndex((id, cell) => id === founderId && world.guild[cell] !== 0);
  if (founderCell < 0 || world.config.rules!.species[world.ruleSpecies[founderCell] - 1]?.role !== 'grazer')
    throw new Error('Founder must be a living grazer in this habitat');
  const originGeneration = world.generation;
  const limit = getSimulationObservationLimit(world);
  const center = founderCell;
  const patch = makePatch(center);
  const unchangedWorld = structuredClone(world);
  const fedWorld = structuredClone(world);
  const unchangedIds = new Set([founderId]);
  const fedIds = new Set([founderId]);
  const unchanged = arm(unchangedWorld, unchangedIds, founderId, patch, 0, 0);
  const fed = arm(fedWorld, fedIds, founderId, patch, 0, 0);
  return { originGeneration, founderId, center, patch, elapsed: 0, done: originGeneration >= limit, unchanged, fed };
}

function advanceFamily(previous: FoodForkArm, nextWorld: SimulationState, founderId: number, patch: readonly number[], addedFood: number): FoodForkArm {
  const familyIds = new Set(previous.familyIds);
  let births = previous.births;
  for (const event of nextWorld.events) {
    if (event.kind !== 'birth' || event.parentId === undefined || !familyIds.has(event.parentId)) continue;
    if (!familyIds.has(event.organismId)) {
      familyIds.add(event.organismId);
      births++;
    }
  }
  return arm(nextWorld, familyIds, founderId, patch, births, addedFood);
}

export function stepFoodFamilyFork(fork: FoodFamilyFork): FoodFamilyFork {
  if (fork.done) return fork;
  const target = Math.min(MAX_TRANSITIONS, getSimulationObservationLimit(fork.unchanged.world) - fork.originGeneration);
  if (fork.elapsed >= target || fork.unchanged.world.outcome !== 'running' || fork.fed.world.outcome !== 'running')
    return { ...fork, done: true };

  const unchangedWorld = stepSimulation(fork.unchanged.world);
  const fedInput = fork.elapsed < PULSE_TRANSITIONS ? { ...fork.fed.world, resources: fork.fed.world.resources.slice() } : fork.fed.world;
  let newlyAdded = 0;
  if (fork.elapsed < PULSE_TRANSITIONS) {
    const cap = resourceCap(fedInput.config);
    for (const cell of fork.patch) {
      const amount = Math.max(0, Math.min(FOOD_PER_CELL, cap - fedInput.resources[cell]));
      fedInput.resources[cell] += amount;
      newlyAdded += amount;
    }
  }
  const fedWorld = stepSimulation(fedInput);
  const unchanged = advanceFamily(fork.unchanged, unchangedWorld, fork.founderId, fork.patch, 0);
  const fed = advanceFamily(fork.fed, fedWorld, fork.founderId, fork.patch, fork.fed.addedFood + newlyAdded);
  const elapsed = fork.elapsed + 1;
  const limit = getSimulationObservationLimit(fork.unchanged.world);
  const done = elapsed >= MAX_TRANSITIONS || fork.originGeneration + elapsed >= limit ||
    unchangedWorld.outcome !== 'running' || fedWorld.outcome !== 'running';
  if (unchangedWorld.generation !== fedWorld.generation) throw new Error('Food fork arms diverged in generation');
  return { ...fork, elapsed, done, unchanged, fed };
}
