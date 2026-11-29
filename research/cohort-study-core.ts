import type { SpatialPatch, SpatialPatchFrame, SpatialPatchLink } from '../src/game/spatial-patch';
import { matchSpatialPatches, spatialComponents } from '../src/game/spatial-patch';

export type TrackStopReason = 'split' | 'merge' | 'loss' | 'ambiguous' | 'new' | 'no_initial_component';
export type TrackStep = { previousId: string; currentId: string; patch: SpatialPatch };

/** Resolve only the selected patch's sole, reciprocal continuation. */
export function continueSelectedPatch(
  previousId: string,
  currentId: string,
  links: readonly SpatialPatchLink[],
  patches: readonly SpatialPatch[],
): { step: TrackStep } | { stop: TrackStopReason } {
  const outgoing = links.filter((link) => link.from === previousId);
  if (outgoing.length !== 1) return { stop: classify(outgoing) };
  const link = outgoing[0];
  if (link.status !== 'continued') return { stop: classify(outgoing) };

  const incoming = links.filter((candidate) => candidate.to === link.to);
  if (incoming.length !== 1 || incoming[0].from !== previousId || incoming[0].status !== 'continued') {
    return { stop: classify([...outgoing, ...incoming]) };
  }

  const patch = patches.find((candidate) => candidate.id === link.to);
  return patch ? { step: { previousId, currentId: patch.id, patch } } : { stop: 'loss' };
}

function classify(links: readonly SpatialPatchLink[]): TrackStopReason {
  const statuses = new Set(links.map(({ status }) => status));
  if (statuses.has('split')) return 'split';
  if (statuses.has('merge')) return 'merge';
  if (statuses.has('lost')) return 'loss';
  if (statuses.has('new')) return 'new';
  return 'ambiguous';
}

/** Count founder IDs still present in the selected spatial component, not globally. */
export function componentMemberRetention(founderIds: ReadonlySet<number>, component: SpatialPatch): number {
  return component.organismIds.filter((id) => founderIds.has(id)).length;
}

/** Deterministic with-replacement samples; zero eligible locations means zero samples. */
export function matchedControlDraws(
  eligibleCells: readonly number[],
  sampleSize: number,
  seed: number,
  drawCount: number,
): number[][] {
  if (eligibleCells.length === 0 || sampleSize === 0 || drawCount === 0) return [];
  let state = seed >>> 0;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  return Array.from({ length: drawCount }, () => Array.from({ length: sampleSize }, () => eligibleCells[next() % eligibleCells.length]));
}

export function makeFrame(generation: number, width: number, organismAt: ReadonlyMap<number, number>, foodAt: ReadonlyMap<number, number>): SpatialPatchFrame {
  return { generation, width, organismAt, foodAt };
}

export function patchesAt(frame: SpatialPatchFrame): SpatialPatch[] {
  return spatialComponents(frame);
}

export function matchAdjacent(previous: SpatialPatchFrame, current: SpatialPatchFrame) {
  return matchSpatialPatches(previous, current);
}

export function foodMatchSites(frame: SpatialPatchFrame, roundedInitialMean: number): number[] {
  return Array.from({ length: frame.width * frame.width }, (_, cell) => cell)
    .filter((cell) => !frame.organismAt.has(cell) && (frame.foodAt?.get(cell) ?? 0) === roundedInitialMean);
}

export function toroidalChebyshev(a: number, b: number, width: number): number {
  const dx = Math.abs(a % width - b % width);
  const dy = Math.abs(Math.floor(a / width) - Math.floor(b / width));
  return Math.max(Math.min(dx, width - dx), Math.min(dy, width - dy));
}
