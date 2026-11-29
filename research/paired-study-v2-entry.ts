import { createSimulation, stepSimulation, ENGINE_VERSION, GRID_SIZE } from '../src/game/world';
import type { SimulationState } from '../src/game/world';
import { defaultConfig } from '../src/game/setup';
import { writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { captureFrame, overlap, pairBirths, fateById, shuffleLocations, components } from './study-core.mjs';
import type { BirthPair, DeathRecord, Frame } from './study-core.mjs';

const seeds = [11, 29, 47, 83, 101, 137, 173, 211, 251, 307] as const;
const horizon = 180;
const sampleEvery = 10;
const cellCount = GRID_SIZE * GRID_SIZE;
const outputDirectory = resolve(process.argv[2] ?? 'research-output');

interface Snapshot { generation: number; population: number; resources: number; occupiedComponents: number; largestComponent: number; terminalCapture?: boolean }
interface SpatialInterval { fromGeneration: number; toGeneration: number; actualOverlap: number; retainedIds: number; shuffleOverlap: number; previousOccupancy: number; currentOccupancy: number }
interface ParentOffspringCount { parentId: number; offspringCount: number; observedDeath: number | null; aliveAtEnd: boolean }
interface StudyRun { seed: number; engineVersion: string; outcome: SimulationState['outcome']; generation: number; stats: SimulationState['stats']; snapshots: Snapshot[]; spatial: SpatialInterval[]; births: BirthPair[]; perParentOffspringCounts: ParentOffspringCount[] }
interface StudySummary { engineVersion: string; seeds: readonly number[]; horizon: number; sampleEvery: number; runCount: number; totalBirthEvents: number; pairedBirths: number; excludedBirths: number; outcomes: Array<{ seed: number; generation: number; outcome: SimulationState['outcome'] }>; fates: Record<string, number>; spatialIntervals: number; actualOverlapGreaterThanShuffle: number; meanActualMinusShuffle: number }

await mkdir(outputDirectory, { recursive: true });
const runs: StudyRun[] = [];
for (const seed of seeds) {
  let state = createSimulation({ seed, config: defaultConfig(), engineVersion: ENGINE_VERSION, fixedHabitat: { version: 1, observationLimit: horizon } });
  let previousSample: Frame | null = null;
  const snapshots: Snapshot[] = [];
  const spatial: SpatialInterval[] = [];
  const births: BirthPair[] = [];
  const deaths: DeathRecord[] = [];
  const offspringCounts = new Map<number, number>();
  const random = { value: seed >>> 0 };
  for (let generation = 0; generation <= horizon; generation += 1) {
    const frame = captureFrame(state, generation);
    if (generation % sampleEvery === 0 || generation === horizon) {
      const groups = components([...frame.locations.keys()], GRID_SIZE);
      snapshots.push({ generation, population: frame.ids.size, resources: state.stats.resources, occupiedComponents: groups.length, largestComponent: Math.max(0, ...groups.map((group) => group.length)) });
      if (previousSample !== null) {
        const observedOverlap = overlap(previousSample, frame);
        const shuffledCells = shuffleLocations(frame.locations.size, cellCount, random);
        const previousLocations = new Set(previousSample.locations.keys());
        const shuffleOverlap = shuffledCells.filter((location) => previousLocations.has(location)).length;
        spatial.push({ fromGeneration: previousSample.generation, toGeneration: generation, actualOverlap: observedOverlap.sameCell, retainedIds: observedOverlap.retainedIds, shuffleOverlap, previousOccupancy: previousSample.ids.size, currentOccupancy: frame.ids.size });
      }
      previousSample = frame;
    }
    if (generation === horizon || state.outcome !== 'running') break;
    const previousState = state;
    const nextState = stepSimulation(previousState);
    for (const birth of pairBirths(previousState, nextState, nextState.events)) {
      births.push(birth);
      offspringCounts.set(birth.parentId, (offspringCounts.get(birth.parentId) ?? 0) + 1);
    }
    for (const event of nextState.events) if (event.kind === 'death') deaths.push({ generation: event.generation, organismId: event.organismId, cause: event.cause ?? null, location: event.at });
    state = nextState;
  }
  const finalFrame = captureFrame(state, state.generation);
  if (snapshots.at(-1)?.generation !== state.generation) {
    const groups = components([...finalFrame.locations.keys()], GRID_SIZE);
    snapshots.push({ generation: state.generation, population: finalFrame.ids.size, resources: state.stats.resources, occupiedComponents: groups.length, largestComponent: Math.max(0, ...groups.map((group) => group.length)), terminalCapture: true });
  }
  const resolvedBirths = fateById(births, deaths, finalFrame.ids, state.generation, horizon);
  const perParentOffspringCounts = [...offspringCounts].map(([parentId, offspringCount]) => ({ parentId, offspringCount, observedDeath: deaths.find((death) => death.organismId === parentId)?.generation ?? null, aliveAtEnd: finalFrame.ids.has(parentId) }));
  runs.push({ seed, engineVersion: ENGINE_VERSION, outcome: state.outcome, generation: state.generation, stats: state.stats, snapshots, spatial, births: resolvedBirths, perParentOffspringCounts });
}
const intervals = runs.flatMap((run) => run.spatial);
const fates = [...new Set(runs.flatMap((run) => run.births.map((birth) => birth.fate ?? 'unknown')))];
const summary: StudySummary = {
  engineVersion: ENGINE_VERSION, seeds, horizon, sampleEvery, runCount: runs.length,
  totalBirthEvents: runs.reduce((total, run) => total + run.births.length, 0),
  pairedBirths: runs.reduce((total, run) => total + run.births.filter((birth) => birth.delta !== undefined).length, 0),
  excludedBirths: runs.reduce((total, run) => total + run.births.filter((birth) => birth.excluded !== null).length, 0),
  outcomes: runs.map((run) => ({ seed: run.seed, generation: run.generation, outcome: run.outcome })),
  fates: Object.fromEntries(fates.map((fate) => [fate, runs.reduce((total, run) => total + run.births.filter((birth) => (birth.fate ?? 'unknown') === fate).length, 0)])),
  spatialIntervals: intervals.length,
  actualOverlapGreaterThanShuffle: intervals.filter((interval) => interval.actualOverlap > interval.shuffleOverlap).length,
  meanActualMinusShuffle: intervals.reduce((total, interval) => total + interval.actualOverlap - interval.shuffleOverlap, 0) / intervals.length,
};
await writeFile(resolve(outputDirectory, 'fundamentals-summary.json'), JSON.stringify(summary, null, 2));
await writeFile(resolve(outputDirectory, 'fundamentals-raw.json'), JSON.stringify({ summary, runs }));
console.log(JSON.stringify({ outputDirectory, ...summary }));
