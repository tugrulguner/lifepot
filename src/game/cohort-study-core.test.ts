import { describe, expect, it } from 'vitest';
import type { SpatialPatch, SpatialPatchLink } from './spatial-patch';
import { componentMemberRetention, continueSelectedPatch, foodMatchSites, matchedControlDraws, makeFrame, matchAdjacent, patchesAt } from '../../research/cohort-study-core';

const patch = (id: string, organismIds: number[], cells: number[]): SpatialPatch => ({ id, generation: 16, cells, organismIds, foodTotal: 0, foodMean: 0 });
const link = (from: string, to: string, status: SpatialPatchLink['status']): SpatialPatchLink => ({ from, to, status, overlap: 1, jaccard: 1, sharedIds: 0 });

describe('cohort study regression fixtures', () => {
  it('joins the previous-generation patch to its new generation-scoped id', () => {
    const old = makeFrame(15, 4, new Map([[0, 7], [1, 8]]), new Map());
    const next = makeFrame(16, 4, new Map([[0, 7], [1, 8]]), new Map());
    const result = matchAdjacent(old, next);
    const previous = patchesAt(old)[0];
    const joined = continueSelectedPatch(previous.id, next.generation.toString(), result.links, result.patches);
    expect('step' in joined).toBe(true);
    if ('step' in joined) expect(joined.step.currentId).toBe(result.patches[0].id);
    expect(previous.id).not.toBe(result.patches[0].id);
  });

  it('counts founder retention in the selected component, excluding other components', () => {
    const founders = new Set([10, 11]);
    const selected = patch('16:0', [10], [0]);
    const other = patch('16:8', [11], [8]);
    expect(componentMemberRetention(founders, selected)).toBe(1);
    expect(componentMemberRetention(founders, other)).toBe(1);
    expect(componentMemberRetention(founders, patch('16:0', [10, 12], [0, 1]))).toBe(1);
  });

  it('returns matcher-derived stop categories including ambiguous and merge', () => {
    const target = patch('16:1', [1], [1]);
    expect(continueSelectedPatch('15:0', '16', [link('15:0', '16:1', 'ambiguous')], [target])).toEqual({ stop: 'ambiguous' });
    expect(continueSelectedPatch('15:0', '16', [link('15:0', '16:1', 'merge')], [target])).toEqual({ stop: 'merge' });
  });

  it('returns zero control draws when there are no eligible matched sites', () => {
    expect(matchedControlDraws([], 4, 17, 100)).toEqual([]);
    expect(matchedControlDraws([2], 2, 17, 3)).toHaveLength(3);
  });

  it('matches only empty control cells at the measured initial food value', () => {
    const frame = makeFrame(15, 2, new Map([[0, 7], [3, 8]]), new Map([[0, 4], [1, 4], [2, 3], [3, 4]]));
    expect(foodMatchSites(frame, 4)).toEqual([1]);
    expect(matchedControlDraws(foodMatchSites(frame, 4), 2, 19, 5)).toEqual(Array.from({ length: 5 }, () => [1, 1]));
  });
});
