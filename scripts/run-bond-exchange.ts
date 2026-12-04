import { createExchange, stepExchange } from '../src/game/bond-exchange';
import { largestBondedComponent } from '../src/game/exchange-component';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rows = [];
for (const food of ['scarce', 'rich'] as const) {
  for (const seed of [11, 29, 47, 83, 101, 137, 173, 211, 251, 307]) {
    for (const enabled of [false, true]) {
      let state = createExchange(seed, food, enabled);
      let peak = largestBondedComponent(state.frame.bonds);
      while (state.frame.world.generation < 180 && state.frame.world.outcome === 'running') {
        state = stepExchange(state);
        peak = Math.max(peak, largestBondedComponent(state.frame.bonds));
      }
      const { frame, totalTransfers } = state;
      rows.push({ seed, food, enabled, generation: frame.world.generation,
        largestFinal: largestBondedComponent(frame.bonds), largestEver: peak,
        living: frame.world.occupied.reduce((n, cell) => n + Number(cell !== 0), 0), totalTransfers });
    }
  }
}
writeFileSync(resolve(process.argv[2] ?? 'research/bond-exchange-outcomes.json'), JSON.stringify(rows, null, 2) + '\n');
