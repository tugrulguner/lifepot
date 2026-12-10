import type { BondFrame } from "./bond-contract";
import type { OrganismEvent } from "./world";

export type NewbornFollow = {
  frame: BondFrame;
  organismId: number;
  cell: number;
  generation: number;
  status: "following" | "divided" | "dead" | "paired-stop";
  daughterId?: number;
  deathCause?: "starvation" | "age" | "predation";
};

export function cellOf(frame: BondFrame, id: number): number {
  for (let at = 0; at < frame.world.organismId.length; at++) {
    if (frame.world.occupied[at] && frame.world.organismId[at] === id) return at;
  }
  return -1;
}

export function beginNewbornFollow(frame: BondFrame, birth: OrganismEvent, pairedStopped = false): NewbornFollow {
  if (birth.kind !== "birth" || cellOf(frame, birth.organismId) < 0 || birth.generation !== frame.world.generation) {
    throw new RangeError("follow requires a living newborn from this native generation");
  }
  return { frame, organismId: birth.organismId, cell: cellOf(frame, birth.organismId), generation: frame.world.generation, status: pairedStopped ? "paired-stop" : "following" };
}

export function advanceNewbornFollow(follow: NewbornFollow, next: BondFrame, pairedStopped = false): NewbornFollow {
  if (follow.status !== "following") return follow;
  if (next.world.generation !== follow.generation + 1) throw new RangeError("newborn follow requires the next native generation");
  const events = next.world.events;
  const division = events.find(event => event.kind === "birth" && event.parentId === follow.organismId);
  const death = events.find(event => event.kind === "death" && event.organismId === follow.organismId);
  if (division) return { ...follow, frame: next, generation: next.world.generation, status: "divided", daughterId: division.organismId, cell: cellOf(next, follow.organismId) };
  if (death) return { ...follow, frame: next, generation: next.world.generation, status: "dead", deathCause: death.cause, cell: death.at };
  const cell = cellOf(next, follow.organismId);
  if (cell < 0 || pairedStopped || next.world.outcome !== "running" || next.world.generation >= 180) {
    return { ...follow, frame: next, generation: next.world.generation, status: "paired-stop", cell: cell < 0 ? follow.cell : cell };
  }
  return { ...follow, frame: next, generation: next.world.generation, cell };
}
