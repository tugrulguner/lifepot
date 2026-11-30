import type { DaughterBond } from "./bond-contract";
import type { SimulationState } from "./world";

export type BondSegment = { from: readonly [number, number]; to: readonly [number, number]; wrapsX: boolean; wrapsY: boolean };
export function indexOrganisms(world: SimulationState): Map<number, number> {
  const index = new Map<number, number>();
  for (let i = 0; i < world.organismId.length; i++) if (world.occupied[i] === 1) index.set(world.organismId[i], i);
  return index;
}

/** Shortest toroidal segment between a real parent/daughter pair, in cell coordinates. */
export function bondSegment(world: SimulationState, bond: DaughterBond, size = 50, index: ReadonlyMap<number, number> = indexOrganisms(world)): BondSegment | null {
  const parent = index.get(bond.parent) ?? -1, daughter = index.get(bond.daughter) ?? -1;
  if (parent < 0 || daughter < 0) return null;
  const x1 = parent % size + .5, y1 = Math.floor(parent / size) + .5;
  const x2 = daughter % size + .5, y2 = Math.floor(daughter / size) + .5;
  const dx = ((x2 - x1 + size / 2) % size + size) % size - size / 2;
  const dy = ((y2 - y1 + size / 2) % size + size) % size - size / 2;
  return { from: [x1, y1], to: [x1 + dx, y1 + dy], wrapsX: x1 + dx < 0 || x1 + dx >= size, wrapsY: y1 + dy < 0 || y1 + dy >= size };
}

export function familyIds(id: number, bonds: readonly DaughterBond[]): Set<number> {
  const family = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const bond of bonds) if (family.has(bond.parent) || family.has(bond.daughter)) {
      if (!family.has(bond.parent)) { family.add(bond.parent); changed = true; }
      if (!family.has(bond.daughter)) { family.add(bond.daughter); changed = true; }
    }
  }
  return family;
}
