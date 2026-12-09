import { describe, expect, it } from 'vitest';
import { createBondHabitat, stepBondHabitat } from './bond-habitat';
import { createMutationFork, mutationBirths, stepMutationFork } from './bond-mutation';
import { familyDifferenceAt } from './bond-first-difference';

function firstMutation(seed: number, food: 'rich' | 'scarce' = 'rich') {
  let before = createBondHabitat(seed, 'inherited', food);
  while (before.world.outcome === 'running') {
    const next = stepBondHabitat(before);
    const [birth] = mutationBirths(before, next);
    if (birth) return createMutationFork(before, birth);
    before = next;
  }
  throw new Error('Fixture did not produce its enrolled mutation');
}

describe('first named family difference', () => {
  it('measures attachment only at the actual focal birth, which is not a descendant birth', () => {
    const fork = firstMutation(4);
    expect(familyDifferenceAt(fork, 'attachment')).toEqual({ generation: 2, metric: 'attachment', observed: 1, unchanged: 0, cell: 2454 });
    expect(familyDifferenceAt(fork, 'births')).toBeNull();
    expect(familyDifferenceAt(stepMutationFork(fork), 'attachment')).toBeNull();
    expect(familyDifferenceAt(firstMutation(11, 'scarce'), 'attachment')).toBeNull();
  });

  it.each([
    { seed: 4, food: 'rich' as const, generation: 11, observed: 0, unchanged: 1, cell: 2454 },
    { seed: 11, food: 'scarce' as const, generation: 89, observed: 3, unchanged: 2, cell: 2413 },
  ])('highlights a site with an unmatched birth, seed $seed ($food)', ({seed, food, ...expected}) => {
    let fork = firstMutation(seed, food);
    while (fork.observed.frame.world.generation < expected.generation) {
      expect(familyDifferenceAt(fork, 'births')).toBeNull();
      fork = stepMutationFork(fork);
    }
    expect(familyDifferenceAt(fork, 'births')).toEqual({ metric: 'births', ...expected });
  });

  it('does not mistake equal counts for a difference even at the paired horizon', () => {
    let fork = firstMutation(1847);
    for (;;) {
      expect(familyDifferenceAt(fork, 'births')).toBeNull();
      if (fork.ended) break;
      fork = stepMutationFork(fork);
    }
    expect(fork.observed.frame.world.generation).toBe(180);
  });

  it('does not change either native continuation', () => {
    const tested = firstMutation(4), control = firstMutation(4);
    familyDifferenceAt(tested, 'births'); familyDifferenceAt(tested, 'attachment');
    expect(stepMutationFork(tested)).toEqual(stepMutationFork(control));
  });
});
