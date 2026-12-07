import { describe, expect, it } from "vitest";
import { createBondHabitat, stepBondHabitat } from "./bond-habitat";
import { createMutationFork, mutationBirths, splitComponents, stepMutationFork } from "./bond-mutation";
import { snapshotSimulation } from "./world";

describe("mutation observation forks", () => {
  it("classifies every split continuation, including the focal/newborn piece", () => {
    expect(splitComponents([[1, 2, 3, 4]], [[1, 2, 9], [3, 4]])).toEqual([[1, 2, 9], [3, 4]]);
  });

  it("does not mistake attrition, turnover, or an unchanged component for a split", () => {
    expect(splitComponents([[1, 2, 3]], [[1, 2]])).toEqual([]);
    expect(splitComponents([[1, 2, 3]], [[1], [4]])).toEqual([]);
    expect(splitComponents([[1, 2], [3]], [[1, 2], [3]])).toEqual([]);
  });

  it("credits only uniquely continued pieces until a later internal birth, not an ancestor which already split again", () => {
    let before = createBondHabitat(29, "inherited", "rich");
    before = stepBondHabitat(before);
    const [birth] = mutationBirths(before, stepBondHabitat(before));
    let fork = createMutationFork(before, birth);
    while (!fork.ended) fork = stepMutationFork(fork);
    // Independent backward trace from actual bonded births to the last partition.
    expect([fork.observed.growingPieces, fork.unchanged.growingPieces]).toEqual([39, 43]);
  });

  it("rejects a supplied birth that disagrees with the measured native event", () => {
    let before = createBondHabitat(11, "inherited", "rich");
    let birth: ReturnType<typeof mutationBirths>[number] | undefined;
    for (let i = 0; i < 100 && !birth; i++) {
      const after = stepBondHabitat(before);
      birth = mutationBirths(before, after)[0];
      if (!birth) before = after;
    }
    expect(birth).toBeDefined();
    expect(() => createMutationFork(before, { ...birth!, daughterValue: birth!.parentValue })).toThrow(RangeError);
  });

  it("reports only surviving inherited births whose propensity changed", () => {
    let before = createBondHabitat(11, "inherited", "rich");
    let births: ReturnType<typeof mutationBirths> = [];
    for (let i = 0; i < 100 && !births.length; i++) {
      const after = stepBondHabitat(before);
      births = mutationBirths(before, after);
      before = after;
    }
    expect(births.length).toBeGreaterThan(0);
    expect(births).toEqual([...births].sort((a, b) => a.daughter - b.daughter));
    expect(births.every((birth) => birth.parentValue !== birth.daughterValue)).toBe(true);
  });

  it("matches both arms from the same prebirth state and changes only focal pre-attachment propensity", () => {
    let selected: { before: ReturnType<typeof createBondHabitat>; birth: NonNullable<ReturnType<typeof mutationBirths>[number]> } | undefined;
    for (let seed = 0; seed < 400 && !selected; seed++) {
      let before = createBondHabitat(seed, "inherited", "rich");
      for (let i = 0; i < 120 && !selected; i++) {
        const after = stepBondHabitat(before);
        for (const birth of mutationBirths(before, after)) {
          const fork = createMutationFork(before, birth);
          const observedBond = fork.observed.frame.formed.some((edge) => edge.daughter === birth.daughter);
          const unchangedBond = fork.unchanged.frame.formed.some((edge) => edge.daughter === birth.daughter);
          if (observedBond !== unchangedBond) { selected = { before, birth }; break; }
        }
        before = after;
      }
    }
    expect(selected).toBeDefined();
    const { before, birth } = selected!;
    const prior = snapshotSimulation(before.world);
    const fork = createMutationFork(before, birth);
    expect(snapshotSimulation(before.world)).toEqual(prior);
    expect(fork.observed.frame.world.generation).toBe(before.world.generation + 1);
    expect(fork.unchanged.frame.world.generation).toBe(before.world.generation + 1);
    expect(fork.observed.frame.world.rngState).toBe(fork.unchanged.frame.world.rngState);
    expect(fork.observed.frame.world.events).toEqual(fork.unchanged.frame.world.events);
    expect(fork.observed.frame.propensity.get(birth.daughter)).toBe(birth.daughterValue);
    expect(fork.unchanged.frame.propensity.get(birth.daughter)).toBe(birth.parentValue);
    for (const [id, value] of fork.observed.frame.propensity) {
      if (id !== birth.daughter) expect(fork.unchanged.frame.propensity.get(id)).toBe(value);
    }
    expect(fork.observed.frame.formed.filter((edge) => edge.daughter !== birth.daughter)).toEqual(
      fork.unchanged.frame.formed.filter((edge) => edge.daughter !== birth.daughter),
    );
    expect(fork.observed.frame.formed.some((edge) => edge.daughter === birth.daughter)).not.toBe(
      fork.unchanged.frame.formed.some((edge) => edge.daughter === birth.daughter),
    );
  });

  it("tracks descendants relative to focal daughter and step arms in lockstep", () => {
    let before = createBondHabitat(11, "inherited", "rich");
    let birth;
    for (let i = 0; i < 100 && !birth; i++) {
      const after = stepBondHabitat(before);
      birth = mutationBirths(before, after)[0];
      if (!birth) before = after;
    }
    const fork = createMutationFork(before, birth!);
    expect(fork.observed.livingDescendants).not.toContain(birth!.daughter);
    expect(fork.unchanged.livingDescendants).not.toContain(birth!.daughter);
    let advanced = fork;
    for (let i = 0; i < 12 && !advanced.ended; i++) advanced = stepMutationFork(advanced);
    expect(advanced.observed.frame.world.generation).toBe(advanced.unchanged.frame.world.generation);
    expect(advanced.observed.growingPieces).toBeGreaterThanOrEqual(0);
    expect(advanced.unchanged.growingPieces).toBeGreaterThanOrEqual(0);
  });

  it("counts a detached family-bonded piece only after its internal bonded birth", () => {
    let grew = false;
    for (let seed = 0; seed < 60 && !grew; seed++) {
      let before = createBondHabitat(seed, "inherited", "rich");
      for (let i = 0; i < 80 && !grew && before.world.outcome === "running"; i++) {
        const after = stepBondHabitat(before);
        const birth = mutationBirths(before, after)[0];
        if (birth) {
          let fork = createMutationFork(before, birth);
          for (let step = 0; step < 100 && !fork.ended && !grew; step++) {
            grew = fork.observed.growingPieces > 0 || fork.unchanged.growingPieces > 0;
            if (!grew) fork = stepMutationFork(fork);
          }
        }
        before = after;
      }
    }
    expect(grew).toBe(true);
  }, 90000);

  it("uses null when the inherited parent is absent from the post-birth frame", () => {
    let before = createBondHabitat(11, "inherited", "rich");
    let after = before;
    let actual: ReturnType<typeof mutationBirths>[number] | undefined;
    for (let i = 0; i < 100 && !actual; i++) {
      const next = stepBondHabitat(before);
      actual = mutationBirths(before, next)[0];
      if (actual) after = next;
      else before = next;
    }
    expect(actual).toBeDefined();
    expect(actual!.parentAt).not.toBeNull();
    const occupied = after.world.occupied.slice();
    occupied[actual!.parentAt!] = 0;
    const parentAbsent = { ...after, world: { ...after.world, occupied } };
    expect(mutationBirths(before, parentAbsent).find((birth) => birth.daughter === actual!.daughter)?.parentAt).toBeNull();
  });

  it("returns no births when there is no actual changed surviving inherited newborn", () => {
    const before = createBondHabitat(83, "off", "scarce");
    expect(mutationBirths(before, stepBondHabitat(before))).toEqual([]);
  });
});
