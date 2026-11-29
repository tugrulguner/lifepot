import type { SimulationState, OrganismEvent } from '../src/game/world';
export interface Frame { generation: number; locations: Map<number, number>; ids: Set<number> }
export interface BirthPair { generation: number; parentId: number; organismId: number; parentSlot: number | null; childSlot: number; parentTraits?: number[]; offspringTraits?: number[]; delta?: number[]; excluded: string | null; fate?: string }
export interface DeathRecord { generation: number; organismId: number; cause: string | null; location: number }
export function captureFrame(state: SimulationState, generation: number): Frame;
export function overlap(previous: Frame, current: Frame): { sameCell: number; retainedIds: number };
export function pairBirths(previousState: SimulationState, nextState: SimulationState, events: OrganismEvent[]): BirthPair[];
export function fateById(births: BirthPair[], deaths: DeathRecord[], terminalIds: Set<number>, observedGeneration: number, horizon: number): BirthPair[];
export function shuffleLocations(count: number, cellCount: number, rng: { value: number }): number[];
export function components(locations: number[], width: number): number[][];
