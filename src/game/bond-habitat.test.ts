import { describe, expect, it } from "vitest";
import { BOND_RULE_VERSION } from "./bond-contract";
import { createBondHabitat, stepBondHabitat } from "./bond-habitat";
import { snapshotSimulation, stepSimulation } from "./world";

describe("versioned daughter-bond habitat", () => {
  it("keeps off mode bit-identical to the ca-9 mobility trial", () => {
    const frame = createBondHabitat(83, "off", "scarce");
    let expected = frame.world;
    for (let i = 0; i < 12; i++) expected = stepSimulation(expected);
    let actual = createBondHabitat(83, "off", "scarce");
    for (let i = 0; i < 12; i++) actual = stepBondHabitat(actual);
    expect(snapshotSimulation(actual.world)).toEqual(snapshotSimulation(expected));
    expect(actual.bonds).toEqual([]);
  });

  it("records only edges that actually formed, including a parent's later daughters", () => {
    let f = createBondHabitat(11, "fixed", "rich"), branched = false;
    for (let step = 0; step < 60; step++) {
      f = stepBondHabitat(f);
      const parents = new Set<number>();
      for (const edge of f.bonds) { if (parents.has(edge.parent)) branched = true; parents.add(edge.parent); }
      expect(f.bonds.filter(b => b.formedAt === f.world.generation)).toEqual(f.formed);
    }
    expect(branched).toBe(true);
  });

  it("changes a tethered grazer's real movement destination", () => {
    let found = false;
    for (let seed = 0; seed < 100 && !found; seed++) {
      let frame = createBondHabitat(seed, "inherited", "scarce");
      for (let step = 0; step < 80 && !frame.bonds.length; step++) frame = stepBondHabitat(frame);
      if (!frame.bonds.length) continue;
      const withBond = stepBondHabitat(frame);
      const without = stepBondHabitat({ ...frame, bonds: [] });
      found = !withBond.world.organismId.every((id, i) => id === without.world.organismId[i]);
    }
    expect(found).toBe(true);
  });

  it("keeps bonded pairs alive, local and independently breakable", () => {
    let sawBirth = false;
    let sawRelease = false;
    for (let seed = 0; seed < 20 && !sawRelease; seed++) {
      let frame = createBondHabitat(seed, "inherited", "rich");
      for (let i = 0; i < 120; i++) {
        frame = stepBondHabitat(frame);
        sawBirth ||= frame.world.events.some((event) => event.kind === "birth");
        sawRelease ||= frame.broken.some((entry) => entry.reason === "release");

        for (const bond of frame.bonds) {
          const p = frame.world.organismId.indexOf(bond.parent);
          const d = frame.world.organismId.indexOf(bond.daughter);
          expect(p).toBeGreaterThanOrEqual(0);
          expect(d).toBeGreaterThanOrEqual(0);
          const dx = Math.min(Math.abs(p % 50 - d % 50), 50 - Math.abs(p % 50 - d % 50));
          const dy = Math.min(Math.abs(Math.floor(p / 50) - Math.floor(d / 50)), 50 - Math.abs(Math.floor(p / 50) - Math.floor(d / 50)));
          expect(Math.max(dx, dy)).toBeLessThanOrEqual(1);
        }
        expect(frame.version).toBe(BOND_RULE_VERSION);
      }
    }
    expect(sawBirth).toBe(true);
    expect(sawRelease).toBe(true);
    // Force senescence of a live tethered endpoint to isolate loss from chance release.
    let aged = createBondHabitat(11, "fixed", "rich");
    while (!aged.bonds.length && aged.world.outcome === "running") aged = stepBondHabitat(aged);
    const edge = aged.bonds[0]; expect(edge).toBeDefined();
    const age = aged.world.age.slice(); age[aged.world.organismId.indexOf(edge.parent)] = 190;
    const after = stepBondHabitat({...aged, world:{...aged.world,age}});
    expect(after.broken).toContainEqual({bond:edge,reason:"loss"});
    expect(after.world.events.some(e=>e.kind === "death" && e.organismId === edge.parent)).toBe(true);
  });

  it("creates inherited propensity variation, but fixed mode retains founder trait", () => {
    const inherited = createBondHabitat(11, "inherited", "rich");
    const fixed = createBondHabitat(11, "fixed", "rich");
    let varied = false;
    let current = inherited;
    for (let i = 0; i < 100; i++) {
      current = stepBondHabitat(current);
      if ([...current.propensity.values()].some((value) => value !== inherited.propensity.values().next().value)) varied = true;
      if (varied) break;
    }
    expect(varied).toBe(true);
    let fixedNext = fixed;
    for (let i = 0; i < 100; i++) fixedNext = stepBondHabitat(fixedNext);
    const fixedFounder = [...fixed.propensity.values()][0];
    expect(fixedFounder).toBeGreaterThanOrEqual(0);
    expect(fixedFounder).toBeLessThanOrEqual(255);
    expect([...fixedNext.propensity.values()].every((value) => value === fixedFounder)).toBe(true);
  });
});
