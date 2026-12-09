import type { BondFrame } from "./bond-contract";
import { stepBondHabitat, stepBondHabitatForMutationFork } from "./bond-habitat";

type MutationBirth = {
  generation: number;
  parent: number;
  daughter: number;
  parentValue: number;
  daughterValue: number;
  parentAt: number | null;
  daughterAt: number;
};
type MutationArm = { frame: BondFrame; descendantBirthCells: readonly number[]; livingDescendants: readonly number[]; growingPieces: number };
type MutationFork = { birth: MutationBirth; observed: MutationArm; unchanged: MutationArm; ended: boolean };
type Piece = { ids: readonly number[]; generation: number; key: string };
type InternalArm = MutationArm & { family: Set<number>; pendingPieces: Piece[]; growingPieceIds: Set<string> };
export type { MutationBirth, MutationArm, MutationFork };

function livingIds(frame: BondFrame): Set<number> {
  const ids = new Set<number>();
  for (let i = 0; i < frame.world.organismId.length; i++) if (frame.world.occupied[i]) ids.add(frame.world.organismId[i]);
  return ids;
}
function componentSets(frame: BondFrame, family: ReadonlySet<number>): number[][] {
  const living = livingIds(frame);
  const adjacency = new Map<number, Set<number>>();
  for (const id of family) if (living.has(id)) adjacency.set(id, new Set());
  for (const bond of frame.bonds) {
    if (!adjacency.has(bond.parent) || !adjacency.has(bond.daughter)) continue;
    adjacency.get(bond.parent)!.add(bond.daughter);
    adjacency.get(bond.daughter)!.add(bond.parent);
  }
  const components: number[][] = [];
  const seen = new Set<number>();
  for (const id of adjacency.keys()) {
    if (seen.has(id)) continue;
    const stack = [id], component: number[] = [];
    seen.add(id);
    while (stack.length) {
      const current = stack.pop()!;
      component.push(current);
      for (const neighbor of adjacency.get(current)!) if (!seen.has(neighbor)) { seen.add(neighbor); stack.push(neighbor); }
    }
    component.sort((a, b) => a - b);
    components.push(component);
  }
  return components;
}


/** Family components connected by stable organism IDs across one frame transition. */
function overlapMap(previous: readonly number[][], current: readonly number[][]): Map<number, Set<number>> {
  const currentById = new Map<number, number>();
  current.forEach((component, index) => component.forEach((id) => currentById.set(id, index)));
  const overlaps = new Map<number, Set<number>>();
  previous.forEach((component, index) => {
    const destinations = new Set<number>();
    for (const id of component) {
      const next = currentById.get(id);
      if (next !== undefined) destinations.add(next);
    }
    overlaps.set(index, destinations);
  });
  return overlaps;
}
export function splitComponents(previous: readonly number[][], current: readonly number[][]): number[][] {
  const overlaps = overlapMap(previous, current);
  const splitIndices = new Set<number>();
  for (const destinations of overlaps.values()) if (destinations.size > 1) for (const index of destinations) splitIndices.add(index);
  return [...splitIndices].map((index) => current[index]);
}
function refreshArm(frame: BondFrame, birth: MutationBirth, family: Set<number>, priorComponents: number[][], pendingPieces: Piece[], growingPieceIds: Set<string>): InternalArm {
  const descendantBirthCells: number[] = [];
  for (const event of frame.world.events) {
    if (event.kind === "birth" && event.parentId !== undefined && family.has(event.parentId)) {
      family.add(event.organismId);
      if (event.organismId !== birth.daughter) descendantBirthCells.push(event.at);
    }
  }
  const living = livingIds(frame);
  const components = componentSets(frame, family);
  const overlaps = overlapMap(priorComponents, components);
  const componentById = new Map<number, number>();
  components.forEach((component, index) => component.forEach((id) => componentById.set(id, index)));

  const predecessorCount = components.map(() => 0);
  for (const targets of overlaps.values()) for (const j of targets) predecessorCount[j]++;
  const pendingAt = new Map(pendingPieces.map(piece => [piece.ids[0], piece]));
  const grew = new Set<number>();
  for (const edge of frame.formed) {
    const j = componentById.get(edge.parent);
    if (j !== undefined && componentById.get(edge.daughter) === j) grew.add(j);
  }
  const remaining: Piece[] = [];
  for (const [i, targets] of overlaps) for (const j of targets) {
    if (predecessorCount[j] !== 1) continue;
    const ids = components[j];
    if (targets.size > 1) {
      // A fresh split replaces an older claim; births this step are not later growth.
      remaining.push({ids, generation: frame.world.generation, key: `${frame.world.generation}:${ids[0]}`});
    } else {
      const piece = pendingAt.get(priorComponents[i][0]);
      if (!piece) continue;
      if (grew.has(j)) growingPieceIds.add(piece.key);
      else remaining.push({...piece, ids});
    }
  }
  return {
    frame, family, descendantBirthCells, pendingPieces: remaining, growingPieceIds,
    livingDescendants: [...family].filter((id) => id !== birth.daughter && living.has(id)).sort((a, b) => a - b),
    growingPieces: growingPieceIds.size,
  };
}

/** Actual inherited births which both remain alive and differ from their parent's trait. */
export function mutationBirths(before: BondFrame, after: BondFrame): MutationBirth[] {
  if (before.mode !== "inherited" || after.mode !== "inherited" || after.world.generation !== before.world.generation + 1) return [];
  const afterIds = new Map<number, number>();
  for (let at = 0; at < after.world.organismId.length; at++) if (after.world.occupied[at]) afterIds.set(after.world.organismId[at], at);
  const births: MutationBirth[] = [];
  for (const event of after.world.events) {
    if (event.kind !== "birth" || event.parentId === undefined) continue;
    const parentValue = before.propensity.get(event.parentId);
    const daughterValue = after.propensity.get(event.organismId);
    const daughterAt = afterIds.get(event.organismId);
    if (parentValue === undefined || daughterValue === undefined || daughterAt === undefined || parentValue === daughterValue) continue;
    births.push({ generation: after.world.generation, parent: event.parentId, daughter: event.organismId, parentValue, daughterValue, parentAt: afterIds.get(event.parentId) ?? null, daughterAt });
  }
  return births.sort((a, b) => a.daughter - b.daughter);
}

function advanceArm(arm: InternalArm, birth: MutationBirth, value?: number): InternalArm {
  const previousComponents = componentSets(arm.frame, arm.family);
  const nextFrame = value === undefined
    ? stepBondHabitat(arm.frame)
    : stepBondHabitatForMutationFork(arm.frame, { daughter: birth.daughter, value });
  return refreshArm(nextFrame, birth, new Set(arm.family), previousComponents, arm.pendingPieces.slice(), new Set(arm.growingPieceIds));
}

const forkInternals = new WeakMap<MutationFork, { observed: InternalArm; unchanged: InternalArm }>();
function publicFork(birth: MutationBirth, observed: InternalArm, unchanged: InternalArm): MutationFork {
  const fork: MutationFork = {
    birth, observed, unchanged,
    ended: observed.frame.world.outcome !== "running" || unchanged.frame.world.outcome !== "running",
  };
  forkInternals.set(fork, { observed, unchanged });
  return fork;
}
function sameBirth(a: MutationBirth, b: MutationBirth): boolean {
  return a.generation === b.generation && a.parent === b.parent && a.daughter === b.daughter &&
    a.parentValue === b.parentValue && a.daughterValue === b.daughterValue &&
    a.parentAt === b.parentAt && a.daughterAt === b.daughterAt;
}

/** Fork on the measured birth step; only the focal daughter is restored before attachment. */
export function createMutationFork(before: BondFrame, birth: MutationBirth): MutationFork {
  if (before.mode !== "inherited" || birth.generation !== before.world.generation + 1) throw new RangeError("mutation fork must target the next inherited birth generation");
  const seed = (): InternalArm => ({ frame: before, descendantBirthCells: [], family: new Set([birth.daughter]), pendingPieces: [], growingPieceIds: new Set(), livingDescendants: [], growingPieces: 0 });
  // This ordinary native step is also the measurement used to validate the supplied event;
  // reuse it for the observed arm rather than stepping the habitat a second time.
  const observed = advanceArm(seed(), birth);
  const measured = mutationBirths(before, observed.frame).find((candidate) => candidate.daughter === birth.daughter);
  if (!measured || !sameBirth(measured, birth)) throw new RangeError("mutation fork birth does not match the measured native event");
  const unchanged = advanceArm(seed(), birth, measured.parentValue);
  return publicFork(birth, observed, unchanged);
}

/** Advance both matched arms once; stop when either native horizon ends. */
export function stepMutationFork(fork: MutationFork): MutationFork {
  if (fork.ended) return fork;
  const internal = forkInternals.get(fork);
  if (!internal) throw new RangeError("mutation fork state is unavailable");
  return publicFork(fork.birth, advanceArm(internal.observed, fork.birth), advanceArm(internal.unchanged, fork.birth));
}
