import { describe, it } from 'vitest';
import { runBondHabitatTrial } from '../../scripts/run-bond-habitat';

describe('bounded bond-habitat native trial', () => {
  it.skipIf(process.env.BOND_HABITAT_RUN !== '1')('runs the fixed 60-condition matched seed panel', async () => {
    await runBondHabitatTrial();
  }, 600_000);
});
