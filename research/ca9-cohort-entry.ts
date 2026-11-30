import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createSimulation, ENGINE_VERSION, GRID_SIZE, stepSimulation } from '../src/game/world';
import type { SimulationState } from '../src/game/world';
import { defaultConfig } from '../src/game/setup';
import type { SpatialPatchFrame } from '../src/game/spatial-patch';
import { componentMemberRetention, continueSelectedPatch, foodMatchSites, makeFrame, matchedControlDraws, matchAdjacent, patchesAt, toroidalChebyshev, type TrackStopReason } from './cohort-study-core';

const SEEDS = [11, 29, 47, 83, 101, 137, 173, 211, 251, 307] as const;
const SELECTION_GENERATION = 15;
const MAX_GENERATION = 180;
const CONTROL_DRAWS = 100;
const OUTPUT_DIRECTORY = resolve(process.argv[2] ?? 'research-output/ca9-cohort');
type Observation = { generation: number; componentId: string; retainedFounders: number; founderRetention: number; initialFounders: number; displacementChebyshev: number | null; foodAtComponentMean: number; matchedControlMean: number | null; matchedControlDraws: number; eligibleControlSites: number };
type SeedResult = { seed: number; engineVersion: string; selectedAt: number; selectedComponentId: string | null; selectedCellCount: number; initialFounderCount: number; initialFoodMean: number | null; roundedFoodMatch: number | null; eligibleControlSites: number; plannedControlDraws: number; stopReason: TrackStopReason | 'horizon' | 'terminal' | 'no_initial_component'; stoppedAt: number; observations: Observation[] };

function frameOf(state: SimulationState): SpatialPatchFrame {
  const organismAt = new Map<number, number>(); const foodAt = new Map<number, number>();
  for (let cell = 0; cell < state.occupied.length; cell += 1) {
    if (state.occupied[cell] && state.organismId[cell]) organismAt.set(cell, state.organismId[cell]);
    foodAt.set(cell, state.resources[cell]);
  }
  return makeFrame(state.generation, GRID_SIZE, organismAt, foodAt);
}
function meanFood(frame: SpatialPatchFrame, cells: readonly number[]): number | null {
  return cells.length ? cells.reduce((sum, cell) => sum + (frame.foodAt?.get(cell) ?? 0), 0) / cells.length : null;
}
function displacementFromOrigin(origin: readonly number[], cells: readonly number[]): number | null {
  if (!origin.length || !cells.length) return null;
  let minimum = Number.POSITIVE_INFINITY;
  for (const from of origin) {
    for (const to of cells) minimum = Math.min(minimum, toroidalChebyshev(from, to, GRID_SIZE));
  }
  return minimum;
}
async function runSeed(seed: number): Promise<SeedResult> {
  let state: SimulationState = createSimulation({ seed, config: defaultConfig(), engineVersion: ENGINE_VERSION, fixedHabitat: { version: 1, observationLimit: MAX_GENERATION } });
  while (state.generation < SELECTION_GENERATION && state.outcome === 'running') state = stepSimulation(state);
  const initialFrame = frameOf(state);
  const selected = patchesAt(initialFrame).sort((a, b) => b.cells.length - a.cells.length || a.cells[0] - b.cells[0])[0];
  if (!selected) return { seed, engineVersion: ENGINE_VERSION, selectedAt: state.generation, selectedComponentId: null, selectedCellCount: 0, initialFounderCount: 0, initialFoodMean: null, roundedFoodMatch: null, eligibleControlSites: 0, plannedControlDraws: 0, stopReason: 'no_initial_component', stoppedAt: state.generation, observations: [] };
  const founders = new Set(selected.organismIds);
  const initialFoodMean = meanFood(initialFrame, selected.cells)!;
  const roundedFoodMatch = Math.round(initialFoodMean);
  const eligibleSites = foodMatchSites(initialFrame, roundedFoodMatch);
  const controls = matchedControlDraws(eligibleSites, selected.cells.length, seed, CONTROL_DRAWS);
  let previousFrame = initialFrame; let previousPatchId = selected.id;
  let stopReason: SeedResult['stopReason'] = 'horizon'; const observations: Observation[] = [];
  while (state.generation < MAX_GENERATION && state.outcome === 'running') {
    const nextState = stepSimulation(state); const nextFrame = frameOf(nextState);
    const matched = matchAdjacent(previousFrame, nextFrame);
    const continuation = continueSelectedPatch(previousPatchId, String(nextState.generation), matched.links, matched.patches);
    if ('stop' in continuation) { stopReason = continuation.stop; state = nextState; break; }
    const patch = continuation.step.patch;
    const retained = componentMemberRetention(founders, patch);
    const controlMeans = controls.map((draw) => meanFood(nextFrame, draw)).filter((value): value is number => value !== null);
    observations.push({ generation: nextState.generation, componentId: patch.id, retainedFounders: retained, founderRetention: founders.size ? retained / founders.size : 0, initialFounders: founders.size, displacementChebyshev: displacementFromOrigin(selected.cells, patch.cells), foodAtComponentMean: meanFood(nextFrame, patch.cells) ?? 0, matchedControlMean: controlMeans.length ? controlMeans.reduce((sum, value) => sum + value, 0) / controlMeans.length : null, matchedControlDraws: controlMeans.length, eligibleControlSites: eligibleSites.length });
    previousFrame = nextFrame; previousPatchId = patch.id; state = nextState;
  }
  if (state.outcome !== 'running') stopReason = 'terminal';
  return { seed, engineVersion: ENGINE_VERSION, selectedAt: SELECTION_GENERATION, selectedComponentId: selected.id, selectedCellCount: selected.cells.length, initialFounderCount: founders.size, initialFoodMean, roundedFoodMatch, eligibleControlSites: eligibleSites.length, plannedControlDraws: controls.length, stopReason, stoppedAt: state.generation, observations };
}

await mkdir(OUTPUT_DIRECTORY, { recursive: true });
const results = await Promise.all(SEEDS.map(runSeed));
const summary = { engineVersion: ENGINE_VERSION, seeds: SEEDS, selection: 'largest occupied component at generation 15; ties: lowest cell index', tracking: 'consecutive generations; unique reciprocal continuation only; stop on matcher status otherwise', controls: `${CONTROL_DRAWS} deterministic with-replacement draws from unoccupied generation-15 sites exactly matching rounded initial component mean food; no eligible sites means zero draws`, interpretation: 'Descriptive food-conditioned spatial comparison only; not a causal estimate.', results };
await writeFile(resolve(OUTPUT_DIRECTORY, 'ca9-cohort-raw.json'), `${JSON.stringify({ summary, results }, null, 2)}\n`);
await writeFile(resolve(OUTPUT_DIRECTORY, 'ca9-cohort-summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ outputDirectory: OUTPUT_DIRECTORY, results: results.map(({ seed, selectedCellCount, initialFounderCount, eligibleControlSites, plannedControlDraws, stopReason, stoppedAt, observations }) => ({ seed, selectedCellCount, initialFounderCount, eligibleControlSites, plannedControlDraws, stopReason, stoppedAt, observations: observations.length })) }));
