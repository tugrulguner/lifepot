import { describe, expect, it } from "vitest";
import { createBondHabitat, stepBondHabitat } from "./bond-habitat";
import { createMutationFork, mutationBirths, stepMutationFork } from "./bond-mutation";
import { beginNewbornFollow, advanceNewbornFollow, cellOf } from "./bond-newborn-follow";

function forkAt(seed: number, food: "rich" | "scarce", generation: number) {
  let frame = createBondHabitat(seed, "inherited", food);
  let fork = null;
  for (let i = 0; i < generation + 2; i++) {
    const next = stepBondHabitat(frame);
    if (!fork) {
      const birth = mutationBirths(frame, next)[0];
      if (birth) fork = createMutationFork(frame, birth);
    }
    frame = next;
    if (fork && fork.observed.frame.world.generation < generation) fork = stepMutationFork(fork);
  }
  if (!fork) throw new Error(`no inherited birth found for seed ${seed}`);
  return fork;
}

function followBirth(fork: ReturnType<typeof forkAt>, branch: "observed" | "unchanged", id: number) {
  const arm = fork[branch];
  const event = arm.frame.world.events.find(item => item.kind === "birth" && item.organismId === id);
  if (!event) throw new Error(`fixture newborn #${id} missing at ${arm.frame.world.generation}`);
  let follow = beginNewbornFollow(arm.frame, event);
  while (follow.status === "following") {
    const next = stepBondHabitat(follow.frame);
    follow = advanceNewbornFollow(follow, next);
  }
  return follow;
}

describe("native newborn follow", () => {
  it("follows seed-74 newborn #4 to its actual starvation death, without inventing an alternate fate", () => {
    const fork = forkAt(74, "scarce", 11);
    const follow = followBirth(fork, "unchanged", 4);
    expect(follow.status).toBe("dead");
    expect(follow.generation).toBe(43);
    expect(follow.cell).toBe(27);
    expect(follow.deathCause).toBe("starvation");
    expect(follow.frame.world.events.some(event => event.kind === "death" && event.organismId === 4 && event.cause === "starvation")).toBe(true);
  });

  it("labels the rich seed-0 paired horizon with no newborn fate", () => {
    const fork = forkAt(0, "rich", 42);
    const follow = followBirth(fork, "observed", 105);
    expect(follow.status).toBe("paired-stop");
    expect(follow.generation).toBe(180);
    expect(follow.daughterId).toBeUndefined();
    expect(follow.deathCause).toBeUndefined();
    expect(follow.frame.world.events.some(event => event.kind === "death" && event.organismId === 105)).toBe(false);
    expect(follow.frame.world.events.some(event => event.kind === "birth" && event.parentId === 105)).toBe(false);
  });

  it("follows the seed-4 branch-local newborn through movement to its first division", () => {
    const fork = forkAt(4, "rich", 11);
    const follow = followBirth(fork, "unchanged", 4);
    expect(follow.status).toBe("divided");
    expect(follow.generation).toBe(19);
    expect(follow.daughterId).toBe(8);
    expect(cellOf(follow.frame, follow.organismId)).toBe(2404);
    expect(follow.frame.world.events.some(event => event.kind === "birth" && event.organismId === 8 && event.parentId === 4)).toBe(true);
  });
});
