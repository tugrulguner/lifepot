import { describe, expect, it } from "vitest";
import { defaultConfig } from "./setup";
import { createSimulation, GRID_SIZE } from "./world";
import { bondSegment, familyIds } from "./bond-geometry";
import type { DaughterBond } from "./bond-contract";

function worldAt(ids: Array<[number, number, number]>) {
  const state = createSimulation({ seed: 19, config: defaultConfig(), initialPopulation: [] });
  for (const [x, y, id] of ids) { const at = y * GRID_SIZE + x; state.organismId[at] = id; state.occupied[at] = 1; }
  return state;
}

describe("bond geometry", () => {
  it("draws the shortest segment across the torus seam", () => {
    const world = worldAt([[49, 10, 101], [0, 10, 102]]);
    const segment = bondSegment(world, { parent: 101, daughter: 102, formedAt: 0 });
    expect(segment).toEqual({ from: [49.5, 10.5], to: [50.5, 10.5], wrapsX: true, wrapsY: false });
  });
  it("wraps a diagonal bond across both board edges by the shortest route", () => {
    const world = worldAt([[49, 49, 201], [0, 0, 202]]);
    expect(bondSegment(world, { parent: 201, daughter: 202, formedAt: 1 })).toEqual({ from: [49.5, 49.5], to: [50.5, 50.5], wrapsX: true, wrapsY: true });
  });
  it("does not fabricate a bond endpoint after either organism is gone", () => {
    expect(bondSegment(worldAt([[2, 2, 101]]), { parent: 101, daughter: 102, formedAt: 0 })).toBeNull();
  });
  it("follows connected parent and daughter IDs rather than neighboring cells", () => {
    const bonds: DaughterBond[] = [{ parent: 1, daughter: 2, formedAt: 1 }, { parent: 2, daughter: 3, formedAt: 2 }];
    expect([...familyIds(3, bonds)].sort()).toEqual([1, 2, 3]);
    expect([...familyIds(9, bonds)]).toEqual([9]);
  });
});
