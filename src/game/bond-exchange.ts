import { createBondHabitat, stepBondHabitat } from "./bond-habitat";
import type { BondFood, BondFrame } from "./bond-contract";
import { GRID_SIZE } from "./world";

export type ExchangeTransfer = {
  donor: number;
  recipient: number;
  fromGeneration: number;
  donorAt: number;
  recipientAt: number;
};

export type ExchangeFrame = {
  version: "lifepot-bond-exchange-1";
  frame: BondFrame;
  enabled: boolean;
  transfers: readonly ExchangeTransfer[];
  totalTransfers: number;
};

const VERSION = "lifepot-bond-exchange-1" as const;
const TRANSFER_THRESHOLD = 16;
const TRANSFER_AMOUNT = 1;

export function createExchange(seed: number, food: BondFood, enabled: boolean): ExchangeFrame {
  return {
    version: VERSION,
    frame: createBondHabitat(seed, "inherited", food),
    enabled,
    transfers: [],
    totalTransfers: 0,
  };
}

function isLocal(a: number, b: number): boolean {
  const dx0 = Math.abs((a % GRID_SIZE) - (b % GRID_SIZE));
  const dy0 = Math.abs(Math.floor(a / GRID_SIZE) - Math.floor(b / GRID_SIZE));
  const dx = Math.min(dx0, GRID_SIZE - dx0);
  const dy = Math.min(dy0, GRID_SIZE - dy0);
  return Math.max(dx, dy) <= 1;
}

/** Apply the synchronous transfer pass, then advance the unchanged native bond rule. */
export function stepExchange(previous: ExchangeFrame): ExchangeFrame {
  if (previous.frame.world.outcome !== "running") return previous;

  let frame = previous.frame;
  const transfers: ExchangeTransfer[] = [];
  if (previous.enabled) {
    const world = previous.frame.world;
    const atById = new Map<number, number>();
    for (let at = 0; at < world.organismId.length; at++) {
      if (world.guild[at] && world.organismId[at]) atById.set(world.organismId[at], at);
    }

    const edges = [...previous.frame.bonds].sort((a, b) =>
      a.parent - b.parent || a.daughter - b.daughter || a.formedAt - b.formedAt,
    );
    const deltas = new Int16Array(world.energy.length);
    for (const edge of edges) {
      const parentAt = atById.get(edge.parent);
      const daughterAt = atById.get(edge.daughter);
      if (parentAt === undefined || daughterAt === undefined || edge.parent === edge.daughter || !isLocal(parentAt, daughterAt))
        continue;
      const parentEnergy = world.energy[parentAt];
      const daughterEnergy = world.energy[daughterAt];
      const difference = parentEnergy - daughterEnergy;
      if (difference >= TRANSFER_THRESHOLD) {
        deltas[parentAt] -= TRANSFER_AMOUNT;
        deltas[daughterAt] += TRANSFER_AMOUNT;
        transfers.push({
          donor: edge.parent,
          recipient: edge.daughter,
          fromGeneration: world.generation,
          donorAt: parentAt,
          recipientAt: daughterAt,
        });
      } else if (difference <= -TRANSFER_THRESHOLD) {
        deltas[daughterAt] -= TRANSFER_AMOUNT;
        deltas[parentAt] += TRANSFER_AMOUNT;
        transfers.push({
          donor: edge.daughter,
          recipient: edge.parent,
          fromGeneration: world.generation,
          donorAt: daughterAt,
          recipientAt: parentAt,
        });
      }
    }

    if (transfers.length) {
      const energy = world.energy.slice();
      for (let at = 0; at < energy.length; at++) if (deltas[at]) energy[at] += deltas[at];
      frame = { ...previous.frame, world: { ...world, energy } };
    }
    transfers.sort((a, b) => a.donor - b.donor || a.recipient - b.recipient || a.donorAt - b.donorAt);
  }

  const nextFrame = stepBondHabitat(frame);
  return {
    ...previous,
    frame: nextFrame,
    transfers,
    totalTransfers: previous.totalTransfers + transfers.length,
  };
}
