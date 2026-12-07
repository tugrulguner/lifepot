import { BOND_RULE_VERSION, type BondFrame, type BondMode, type BondFood, type DaughterBond } from "./bond-contract";
import { makeMobilityTrial } from "./mobility-trial";
import { GRID_SIZE, stepSimulation } from "./world";

const MUTATION_RADIUS = 8;

/** Keyed draws keep the experimental rule independent from native ca-9 RNG draws. */
function keyed(seed: number, generation: number, organismId: number, salt: number): number {
  let value = (seed ^ Math.imul(generation + 1, 0x9e3779b1) ^ Math.imul(organismId + 1, 0x85ebca6b) ^ salt) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b) >>> 0;
  return (value ^ (value >>> 16)) >>> 0;
}
function unit(seed: number, generation: number, id: number, salt: number): number {
  return keyed(seed, generation, id, salt) / 0x1_0000_0000;
}
function local(a: number, b: number): boolean {
  const dx0 = Math.abs(a % GRID_SIZE - b % GRID_SIZE);
  const dy0 = Math.abs(Math.floor(a / GRID_SIZE) - Math.floor(b / GRID_SIZE));
  return Math.max(Math.min(dx0, GRID_SIZE - dx0), Math.min(dy0, GRID_SIZE - dy0)) <= 1;
}

/** All arms start from the same native single-grazer ca-9 mobility trial. */
export function createBondHabitat(seed: number, mode: BondMode, food: BondFood): BondFrame {
  if (mode !== "off" && mode !== "inherited" && mode !== "fixed") throw new RangeError("invalid bond mode");
  const world = makeMobilityTrial(seed, 64, food);
  const founderId = world.organismId.find(Boolean)!;
  const propensity = mode === "off" ? new Map<number, number>() : new Map([[founderId, keyed(seed, 0, founderId, 0x424f4e44) & 255]]);
  return { version: BOND_RULE_VERSION, world, mode, food, bonds: [], propensity, formed: [], broken: [] };
}

/**
 * lifepot-bonds-1 rule order: start from the ca-9 mobility-trial frame; run one
 * native world step with only tethered-grazer movement vetoed; reconcile parent/child
 * births and make local formation candidates from authoritative organismId positions;
 * inherit/mutate each daughter's propensity; reconcile old edges, dropping dead or
 * nonlocal endpoints; draw independent per-edge release (1/64 per step); then append
 * eligible new edges. The native trial bounds the run to 180 generations. Propensity
 * is clamped to [0,255], per-birth mutation is a symmetric ±1..8 step before clamping,
 * and attachment chance is propensity/256. Fixed mode inherits unchanged, while off
 * delegates exactly to stepSimulation without the movement hook or experimental draws.
 */
export function stepBondHabitat(previous: BondFrame): BondFrame {
  return stepBondHabitatImpl(previous);
}

/** Fork-only path: override one inherited newborn immediately before attachment. */
export function stepBondHabitatForMutationFork(previous: BondFrame, mutationOverride: { daughter: number; value: number }): BondFrame {
  return stepBondHabitatImpl(previous, mutationOverride);
}

function stepBondHabitatImpl(previous: BondFrame, mutationOverride?: { daughter: number; value: number }): BondFrame {
  const before = previous.world;
  if (before.outcome !== "running") return previous;
  if (previous.mode === "off") {
    const world = stepSimulation(before);
    return { ...previous, world, bonds: [], propensity: new Map(), formed: [], broken: [] };
  }
  // Each retained edge already has two living endpoints in the previous frame.
  const anchored = new Set<number>();
  for (const bond of previous.bonds) { anchored.add(bond.parent); anchored.add(bond.daughter); }
  const world = stepSimulation(before, undefined, [], undefined, undefined, undefined, id => !anchored.has(id));
  const atById = new Map<number, number>();
  const nextPropensity = new Map<number, number>();
  for (let at = 0; at < world.organismId.length; at++) {
    if (!world.occupied[at]) continue;
    const id = world.organismId[at];
    atById.set(id, at);
    const inherited = previous.propensity.get(id);
    if (inherited !== undefined) nextPropensity.set(id, inherited);
  }
  const formed: DaughterBond[] = [];
  for (const event of world.events) {
    if (event.kind !== "birth" || event.parentId === undefined) continue;
    const parentValue = previous.propensity.get(event.parentId);
    if (parentValue === undefined) continue;
    let value = parentValue;
    if (previous.mode === "inherited") {
      const magnitude = 1 + keyed(before.seed, world.generation, event.organismId, 0x4d555441) % MUTATION_RADIUS;
      const direction = (keyed(before.seed, world.generation, event.organismId, 0x5349474e) & 1) ? 1 : -1;
      value = Math.max(0, Math.min(255, parentValue + direction * magnitude));
    }
    if (previous.mode === "inherited" && mutationOverride?.daughter === event.organismId) value = mutationOverride.value;
    const daughterAt = atById.get(event.organismId);
    if (daughterAt === undefined) continue;
    nextPropensity.set(event.organismId, value);
    const parentAt = atById.get(event.parentId);
    if (parentAt === undefined || !local(parentAt, daughterAt)) continue;
    if (unit(before.seed, world.generation, event.organismId, 0x464f524d) * 256 < value)
      formed.push({ parent: event.parentId, daughter: event.organismId, formedAt: world.generation });
  }
  const broken: BondFrame['broken'][number][] = [];
  const retained: DaughterBond[] = [];
  for (const bond of previous.bonds) {
    const p = atById.get(bond.parent), d = atById.get(bond.daughter);
    if (p === undefined || d === undefined || !local(p,d)) {
      broken.push({bond, reason:'loss'}); continue;
    }
    // Each daughter can form exactly one edge at birth, so her stable ID keys this edge.
    if ((keyed(before.seed, world.generation, bond.daughter, 0x52454c53) & 63) === 0) broken.push({bond, reason:'release'});
    else retained.push(bond);
  }
  return { ...previous, world, bonds: [...retained, ...formed], propensity: nextPropensity, formed, broken };
}
