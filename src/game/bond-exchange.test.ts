import { describe, expect, it } from "vitest";
import { createBondHabitat, stepBondHabitat } from "./bond-habitat";
import { createExchange, stepExchange, type ExchangeFrame } from "./bond-exchange";
import type { DaughterBond } from "./bond-contract";
import { snapshotSimulation } from "./world";

function adjacentPair(frame: ExchangeFrame): [number, number, number, number] {
  const positions = new Map<number, number>();
  frame.frame.world.organismId.forEach((id, at) => { if (id) positions.set(id, at); });
  const living = [...positions];
  for (const [left, leftAt] of living) for (const [right, rightAt] of living) {
    if (left >= right) continue;
    const dx0 = Math.abs(leftAt % 50 - rightAt % 50);
    const dy0 = Math.abs(Math.floor(leftAt / 50) - Math.floor(rightAt / 50));
    const dx = Math.min(dx0, 50 - dx0), dy = Math.min(dy0, 50 - dy0);
    if (Math.max(dx, dy) <= 1) return [left, leftAt, right, rightAt];
  }
  throw new Error("fixture needs adjacent living organisms");
}

function withNeighbor(frame: ExchangeFrame, parentAt: number, at: number): ExchangeFrame {
  const prior = frame.frame.world;
  const world = {
    ...prior,
    organismId: prior.organismId.slice(), parentId: prior.parentId.slice(), guild: prior.guild.slice(),
    ruleSpecies: prior.ruleSpecies.slice(), occupied: prior.occupied.slice(), energy: prior.energy.slice(),
    age: prior.age.slice(), organismGeneration: prior.organismGeneration.slice(), lineage: prior.lineage.slice(),
    species: prior.species.slice(), strategy: prior.strategy.slice(), traits: prior.traits.slice(),
  };
  const id = world.nextOrganismId;
  world.organismId[at] = id; world.parentId[at] = world.organismId[parentAt];
  world.guild[at] = world.occupied[at] = world.guild[parentAt];
  world.ruleSpecies[at] = world.ruleSpecies[parentAt]; world.energy[at] = 80;
  world.age[at] = world.age[parentAt]; world.organismGeneration[at] = world.organismGeneration[parentAt];
  world.lineage[at] = world.lineage[parentAt]; world.species[at] = world.species[parentAt];
  world.strategy[at] = world.strategy[parentAt];
  world.traits.set(world.traits.slice(parentAt * 5, parentAt * 5 + 5), at * 5);
  world.nextOrganismId++;
  return { ...frame, frame: { ...frame.frame, world } };
}

function pairFrame(enabled = true): ExchangeFrame {
  const base = createExchange(11, "rich", enabled);
  const parentAt = base.frame.world.organismId.findIndex(Boolean);
  const x = parentAt % 50, y = Math.floor(parentAt / 50);
  const at = ((y + 1) % 50) * 50 + x;
  const paired = withNeighbor(base, parentAt, at);
  const left = paired.frame.world.organismId[parentAt], right = paired.frame.world.organismId[at];
  const energy = paired.frame.world.energy.slice();
  energy[parentAt] = 100; energy[at] = 80;
  const bond: DaughterBond = { parent: left, daughter: right, formedAt: 0 };
  return {
    ...paired,
    frame: { ...paired.frame, world: { ...paired.frame.world, energy }, bonds: [bond] },
  };
}

function livingEnergy(frame: ExchangeFrame): number {
  return frame.frame.world.energy.reduce((sum, energy, at) => sum + (frame.frame.world.guild[at] ? energy : 0), 0);
}

describe("opt-in bonded energy exchange", () => {
  it("transfers one unit over an active local edge with a 16-unit gap", () => {
    const before = pairFrame();
    const [donor, donorAt, recipient, recipientAt] = adjacentPair(before);
    const energy = before.frame.world.energy.slice();
    energy[donorAt] = 100;
    energy[recipientAt] = 84;
    const input: ExchangeFrame = { ...before, frame: { ...before.frame, world: { ...before.frame.world, energy } } };

    const expectedEnergy = input.frame.world.energy.slice();
    expectedEnergy[donorAt] -= 1; expectedEnergy[recipientAt] += 1;
    const expected = stepBondHabitat({ ...input.frame, world: { ...input.frame.world, energy: expectedEnergy } });

    const next = stepExchange(input);

    expect(next.transfers).toEqual([{ donor, recipient, fromGeneration: input.frame.world.generation, donorAt, recipientAt }]);
    expect(snapshotSimulation(next.frame.world)).toEqual(snapshotSimulation(expected.world));
    expect(next.totalTransfers).toBe(1);
  });

  it("uses pre-pass energies for simultaneous decisions and ignores bond ordering", () => {
    const base = pairFrame();
    const [a, aAt, b, bAt] = adjacentPair(base);
    const cAt = aAt + 1;
    const chained = withNeighbor(base, aAt, cAt);
    const c = chained.frame.world.organismId[cAt];
    const energy = chained.frame.world.energy.slice();
    energy[aAt] = 116; energy[bAt] = 100; energy[cAt] = 84;
    const bonds: DaughterBond[] = [{ parent: a, daughter: b, formedAt: 0 }, { parent: b, daughter: c, formedAt: 0 }];
    const make = (edges: DaughterBond[]) => ({ ...chained, frame: { ...chained.frame, world: { ...chained.frame.world, energy: energy.slice() }, bonds: edges } });

    const forward = stepExchange(make(bonds));
    const reverse = stepExchange(make([...bonds].reverse()));

    expect(forward.transfers).toEqual([
      { donor: a, recipient: b, fromGeneration: 0, donorAt: aAt, recipientAt: bAt },
      { donor: b, recipient: c, fromGeneration: 0, donorAt: bAt, recipientAt: cAt },
    ]);
    expect([...forward.frame.world.energy]).toEqual([...reverse.frame.world.energy]);
    expect(forward.transfers).toEqual(reverse.transfers);
  });

  it("conserves total energy within Float32 tolerance and does not mutate prior frame", () => {
    const before = pairFrame();
    const [, aAt, , bAt] = adjacentPair(before);
    const energy = before.frame.world.energy.slice();
    energy[aAt] = 100.125; energy[bAt] = 84.125;
    const input = { ...before, frame: { ...before.frame, world: { ...before.frame.world, energy } } };
    const totalBefore = livingEnergy(input);
    const expectedEnergy = input.frame.world.energy.slice();
    expectedEnergy[aAt] -= 1; expectedEnergy[bAt] += 1;
    const expected = stepBondHabitat({ ...input.frame, world: { ...input.frame.world, energy: expectedEnergy } });
    const originalEnergy = input.frame.world.energy.slice();

    const next = stepExchange(input);

    expect(livingEnergy({ ...input, frame: { ...input.frame, world: { ...input.frame.world, energy: expectedEnergy } } })).toBeCloseTo(totalBefore, 4);
    expect(snapshotSimulation(next.frame.world)).toEqual(snapshotSimulation(expected.world));
    expect(next.totalTransfers).toBe(1);
    expect(input.frame.world.energy).toEqual(originalEnergy);
  });

  it("matches native bond simulation exactly when disabled", () => {
    const start = createExchange(83, "scarce", false);
    const native = createBondHabitat(83, "inherited", "scarce");
    let expected = native;
    let actual = start;
    for (let i = 0; i < 8; i++) {
      expected = stepBondHabitat(expected);
      actual = stepExchange(actual);
    }
    expect(snapshotSimulation(actual.frame.world)).toEqual(snapshotSimulation(expected.world));
    expect(actual.transfers).toEqual([]);
    expect(actual.totalTransfers).toBe(0);
  });

  it("does not step terminal frames", () => {
    const terminal = createExchange(47, "scarce", false);
    const previous = { ...terminal, frame: { ...terminal.frame, world: { ...terminal.frame.world, outcome: "extinct" as const } } };
    expect(stepExchange(previous)).toBe(previous);
  });

  it("logs stable organism IDs separately from current cell positions", () => {
    const initial = pairFrame();
    const [a, aAt, b, bAt] = adjacentPair(initial);
    const energy = initial.frame.world.energy.slice(); energy[aAt] = 110; energy[bAt] = 70;
    let current: ExchangeFrame = { ...initial, frame: { ...initial.frame, world: { ...initial.frame.world, energy }, bonds: [{ parent: a, daughter: b, formedAt: 0 }] } };
    const first = stepExchange(current);
    expect(first.transfers[0]).toMatchObject({ donor: a, recipient: b, donorAt: aAt, recipientAt: bAt });
    const movedEnergy = first.frame.world.energy.slice();
    const currentAAt = first.frame.world.organismId.indexOf(a), currentBAt = first.frame.world.organismId.indexOf(b);
    movedEnergy[currentAAt] = 110; movedEnergy[currentBAt] = 70;
    current = { ...first, frame: { ...first.frame, world: { ...first.frame.world, energy: movedEnergy }, bonds: [{ parent: a, daughter: b, formedAt: 0 }] } };
    const second = stepExchange(current);
    expect(second.transfers).toEqual([{ donor: a, recipient: b, fromGeneration: first.frame.world.generation, donorAt: currentAAt, recipientAt: currentBAt }]);
    expect(second.frame.world.organismId.includes(a)).toBe(true);
  });
});
