import { describe, expect, it } from 'vitest';
import { defaultConfig } from './setup';
import { createSimulation, type SimulationState } from './world';
import { advanceWatch, pickPatch } from './live-patch';

function frame(generation:number, members: [number, number][]): SimulationState {
  const state = createSimulation({config:defaultConfig(),seed:11});
  state.generation=generation; state.guild.fill(0); state.organismId.fill(0);
  for (const [cell,id] of members) { state.guild[cell]=1; state.organismId[cell]=id; }
  return state;
}

describe('live patch observation', () => {
  it('keeps the original cohort through replacement, not merely the last frame’s members', () => {
    const initial=pickPatch(frame(0,[[20,1],[21,2]]),20);
    const next=advanceWatch(initial,frame(1,[[20,3],[21,2]]));
    const last=advanceWatch(next,frame(2,[[20,3],[21,4]]));
    if (!('patch' in last)) throw new Error('Expected a continued footprint');
    expect([...last.originals]).toEqual([1,2]);
    expect(last.patch.organismIds.filter(id=>last.originals.has(id))).toEqual([]);
  });
  it('does not silently reacquire a track after an unobserved generation', () => {
    const initial=pickPatch(frame(4,[[10,1]]),10);
    const stopped=advanceWatch(initial,frame(6,[[10,1]]));
    expect(stopped).toEqual({notice:expect.stringContaining('not observed')});
    expect(advanceWatch(stopped,frame(7,[[10,1]]))).toBe(stopped);
    expect(pickPatch(frame(7,[]),10)).toEqual({notice:expect.stringContaining('Empty cell')});
  });
});
