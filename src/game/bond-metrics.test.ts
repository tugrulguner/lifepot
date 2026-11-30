import { describe, expect, it } from 'vitest';
import { summarizeBondTransitions, type BondMetricFrame } from './bond-metrics';

const frame = (generation: number, organisms: Array<[number, number]>, bonds: Array<[number, number]>) => ({
  generation,
  organisms: organisms.map(([id, parentId]) => ({ id, parentId })),
  bonds: bonds.map(([a, b]) => ({ parent: a, daughter: b })),
}) satisfies BondMetricFrame;

describe('bond habitat longitudinal metrics', () => {
  it('counts a persistent split of one prior bonded group, not added births as new fragments', () => {
    const result = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0], [3, 0]], [[1, 2], [2, 3]]),
      frame(1, [[1, 0], [2, 0], [3, 0], [4, 1]], [[1, 2], [1, 4]]),
      frame(2, [[1, 0], [2, 0], [3, 0], [4, 1], [5, 3], [6, 1]], [[1, 2], [1, 4], [3, 5], [1, 6]]),
      frame(3, [[1, 0], [2, 0], [3, 0], [4, 1], [5, 3], [6, 1]], [[1, 2], [1, 4], [3, 5], [1, 6]]),
    ], { minimumViableGroupFrames: 1 });
    expect(result.totalBirths).toBe(3);
    expect(result.confirmedSplits).toHaveLength(1);
    expect(result.confirmedSplits[0]).toMatchObject({ priorGeneration: 0, splitGeneration: 1, confirmedGeneration: 2, priorGroupSize: 3, daughterSizes: [4, 2] });
  });

  it('does not count a bond break that immediately re-fuses or a component retained through a fusion', () => {
    const result = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0], [3, 0]], [[1, 2], [2, 3]]),
      frame(1, [[1, 0], [2, 0], [3, 0]], [[1, 2]]),
      frame(2, [[1, 0], [2, 0], [3, 0]], [[1, 2], [2, 3]]),
    ], { minimumViableGroupFrames: 1 });
    expect(result.confirmedSplits).toHaveLength(0);
  });

  it('recognizes repeated descendant splits and excludes a mere retained-cell loss', () => {
    const result = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [2, 3], [3, 4]]),
      frame(1, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
      frame(2, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
      frame(3, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
      frame(4, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
    ], { minimumViableGroupFrames: 1 });
    expect(result.confirmedSplits).toHaveLength(0);
    expect(result.repeatedDescendantSplits).toBe(0);
    const split = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]], [[1, 2], [2, 3], [3, 4], [4, 5]]),
      frame(1, [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]], [[1, 2], [3, 4], [4, 5]]),
      frame(2, [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 3]], [[1, 2], [3, 4], [3, 6]]),
      frame(3, [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 3]], [[1, 2], [3, 4]]),
      frame(4, [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 3]], [[1, 2], [3, 4]]),
    ], { minimumViableGroupFrames: 1 });
    expect(split.confirmedSplits).toHaveLength(0);
    expect(split.repeatedDescendantSplits).toBe(0);
    expect(split.totalBirths).toBe(1);
  });

  it('counts only real bonds; off frames with no bonds remain unbonded', () => {
    const result = summarizeBondTransitions([frame(0, [[1, 0]], []), frame(1, [[1, 0], [2, 1]], [])]);
    expect(result.trueBondFrames).toBe(0);
    expect(result.maxBondedGroupSize).toBe(0);
    expect(result.totalBirths).toBe(1);
  });

  it('rejects a later split of a group created by fusion of two prior groups', () => {
    const result = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
      frame(1, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [2, 3], [3, 4]]),
      frame(2, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
      frame(3, [[1, 0], [2, 0], [3, 0], [4, 0]], [[1, 2], [3, 4]]),
    ], { minimumViableGroupFrames: 1 });
    expect(result.confirmedSplits).toHaveLength(0);
  });

  it('requires ten observed generations of a connected group for operational split eligibility', () => {
    const result = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0], [3, 0]], [[1, 2], [2, 3]]),
      frame(1, [[1, 0], [2, 0], [3, 0]], [[1, 2]]),
      frame(2, [[1, 0], [2, 0], [3, 0]], [[1, 2]]),
    ]);
    expect(result.longestConsecutiveBondedGroupFrames).toBe(3);
    expect(result.confirmedSplits).toHaveLength(0);
  });

  it('does not qualify a separation unless both daughter fragments grow by a bonded birth after splitting', () => {
    const frames = Array.from({ length: 13 }, (_, g) => frame(g,
      [[1, 0], [2, 0], [3, 0], [4, 0]], g < 10 ? [[1, 2], [2, 3], [3, 4]] : [[1, 2], [3, 4]]));
    const result = summarizeBondTransitions(frames);
    expect(result.confirmedSplits).toHaveLength(0);
  });

  it('does not count births before the split as daughter growth', () => {
    const frames = Array.from({ length: 13 }, (_, g) => {
      const organisms: Array<[number, number]> = [[1, 0], [2, 0], [3, 0], [4, 0]];
      if (g >= 1) organisms.push([5, 1], [6, 3]);
      const bonds: Array<[number, number]> = g < 10 ? [[1, 2], [2, 3], [3, 4]] : [[1, 2], [3, 4]];
      if (g >= 1) bonds.push([1, 5], [3, 6]);
      return frame(g, organisms, bonds);
    });
    expect(summarizeBondTransitions(frames).confirmedSplits).toHaveLength(0);
  });

  it('requires each separated piece to grow locally and does not combine concurrent components', () => {
    const frames = Array.from({ length: 13 }, (_, g) => {
      const organisms: Array<[number, number]> = [[1, 0], [2, 0], [3, 0], [4, 0], [10, 0], [11, 0]];
      const bonds: Array<[number, number]> = g < 10 ? [[1, 2], [2, 3], [3, 4], [10, 11]] : [[1, 2], [3, 4], [10, 11]];
      if (g >= 11) { organisms.push([5, 1]); bonds.push([1, 5]); }
      return frame(g, organisms, bonds);
    });
    expect(summarizeBondTransitions(frames).confirmedSplits).toHaveLength(0);
  });

  it('qualifies a repeated split only when the exact viable daughter later splits and grows', () => {
    const frames = Array.from({ length: 32 }, (_, g) => {
      const organisms: Array<[number, number]> = [[1, 0], [2, 0], [3, 0], [4, 0]];
      const bonds: Array<[number, number]> = g < 10 ? [[1, 2], [2, 3], [3, 4]] : g < 21 ? [[1, 2], [3, 4]] : [[1, 2], [4, 6]];
      if (g >= 11) { organisms.push([5, 1], [6, 3]); bonds.push([1, 5]); if (g < 21) bonds.push([3, 6]); }
      if (g >= 22) { organisms.push([7, 3], [8, 4]); bonds.push([3, 7], [4, 8]); }
      return frame(g, organisms, bonds);
    });
    const result = summarizeBondTransitions(frames);

    expect(result.confirmedSplits).toHaveLength(2);
    expect(result.repeatedDescendantSplits).toBe(1);
  });

  it('rejects re-fused daughters even when both original pieces subsequently give birth', () => {
    const fs = [frame(0, [[1,0],[2,1]], [[1,2]]), frame(1, [[1,0],[2,1]], []),
      frame(2, [[1,0],[2,1],[3,1],[4,2]], [[1,2],[1,3],[2,4]])];
    expect(summarizeBondTransitions(fs,{minimumViableGroupFrames:1}).confirmedSplits).toHaveLength(0);
  });

  it('does not treat skipped generation numbers as consecutive viability frames', () => {
    const result = summarizeBondTransitions([
      frame(0, [[1, 0], [2, 0]], [[1, 2]]),
      frame(1, [[1, 0], [2, 0]], [[1, 2]]),
      frame(2, [[1, 0], [2, 0]], [[1, 2]]),
      frame(20, [[1, 0], [2, 0]], [[1, 2]]),
    ]);
    expect(result.longestConsecutiveBondedGroupFrames).toBe(3);
  });
});
