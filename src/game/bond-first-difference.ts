import type { MutationFork } from "./bond-mutation";

export type DifferenceMetric = "attachment" | "births";
export type FamilyDifference = {
  generation: number;
  metric: DifferenceMetric;
  observed: number;
  unchanged: number;
  cell: number;
};

/** Observe one named difference in the current matched frame; this never advances either arm. */
export function familyDifferenceAt(fork: MutationFork, metric: DifferenceMetric): FamilyDifference | null {
  if (metric === "attachment") {
    // This metric is explicitly the focal daughter's attachment at her birth, not
    // a later family-bond total. Both worlds share the native event's daughter cell.
    if (fork.observed.frame.world.generation !== fork.birth.generation ||
        fork.unchanged.frame.world.generation !== fork.birth.generation) return null;
    const observed = Number(fork.observed.frame.bonds.some(
      (bond) => bond.parent === fork.birth.parent && bond.daughter === fork.birth.daughter,
    ));
    const unchanged = Number(fork.unchanged.frame.bonds.some(
      (bond) => bond.parent === fork.birth.parent && bond.daughter === fork.birth.daughter,
    ));
    return observed === unchanged ? null : {
      generation: fork.birth.generation,
      metric,
      observed,
      unchanged,
      cell: fork.birth.daughterAt,
    };
  }

  // Read actual birth sites, even if a parent or newborn is no longer alive.
  const a = fork.observed.descendantBirthCells, b = fork.unchanged.descendantBirthCells;
  if (a.length === b.length) return null;
  const [more, fewer] = a.length > b.length ? [a, b] : [b, a];
  // Native births reserve a target cell for the tick. Compare sites, not IDs:
  // unrelated births in the two worlds can receive the same organism number.
  const otherSites = new Set(fewer);
  const cell = more.find(at => !otherSites.has(at));
  if (cell === undefined) throw new Error('Unequal native birth totals without an unmatched site');
  return { generation: fork.observed.frame.world.generation, metric, observed: a.length, unchanged: b.length, cell };
}
