import { writeFileSync } from 'node:fs';
import { createBondHabitat, stepBondHabitat } from '../src/game/bond-habitat';
import { createMutationFork, mutationBirths, stepMutationFork } from '../src/game/bond-mutation';

const rows = [];
for (const food of ['scarce', 'rich'] as const) for (const seed of [11, 29, 47, 83, 101, 137, 173, 211, 251, 307]) {
  let before = createBondHabitat(seed, 'inherited', food);
  let enrolled = false;
  while (before.world.outcome === 'running') {
    const after = stepBondHabitat(before);
    const event = mutationBirths(before, after)[0];
    if (!event) { before = after; continue; }
    let pair = createMutationFork(before, event);
    const atBirth = [pair.observed, pair.unchanged].map(arm => arm.frame.formed.some(e => e.daughter === event.daughter));
    while (!pair.ended) pair = stepMutationFork(pair);
    const arms = [pair.observed, pair.unchanged];
    if (arms[0].frame.world.generation !== arms[1].frame.world.generation) throw new Error('Unpaired endpoint');
    rows.push({seed, food, event, atBirth, end:arms[0].frame.world.generation,
      living:arms.map(a => a.livingDescendants.length), growingPieces:arms.map(a => a.growingPieces)});
    enrolled = true;
    break;
  }
  if (!enrolled) rows.push({seed, food, event:null, end:before.world.generation, atBirth:null, living:null, growingPieces:null});
}
writeFileSync(process.argv[2] ?? 'research/bond-mutation-outcomes.json', JSON.stringify(rows, null, 2) + '\n');
