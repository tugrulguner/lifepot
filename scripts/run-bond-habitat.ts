import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createBondHabitat, stepBondHabitat } from '../src/game/bond-habitat';
import { summarizeBondTransitions, type BondMetricFrame } from '../src/game/bond-metrics';

export const BOND_TRIAL_SEEDS = [11, 29, 47, 83, 101, 137, 173, 211, 251, 307] as const;
export const BOND_TRIAL_MODES = ['off', 'inherited', 'fixed'] as const;
export const BOND_TRIAL_FOODS = ['scarce', 'rich'] as const;
export const BOND_TRIAL_HORIZON = 180;

function metricFrame(frame: ReturnType<typeof createBondHabitat>): BondMetricFrame {
  const organisms: BondMetricFrame['organisms'][number][] = [];
  for (let i = 0; i < frame.world.organismId.length; i++) {
    if (frame.world.guild[i] && frame.world.organismId[i]) organisms.push({ id: frame.world.organismId[i], parentId: frame.world.parentId[i] });
  }
  return { generation: frame.world.generation, organisms, bonds: frame.bonds.map(({ parent, daughter }) => ({ parent, daughter })) };
}

/** One arm in memory at a time. Optional raw JSONL stays outside the repository. */
export async function runBondHabitatTrial() {
  const raw = process.env.BOND_HABITAT_RAW_OUT;
  if (raw) { await mkdir(dirname(raw), {recursive:true}); await writeFile(raw, '', {flag:'wx'}); }
  const conditions = [];
  for (const seed of BOND_TRIAL_SEEDS) for (const food of BOND_TRIAL_FOODS) for (const mode of BOND_TRIAL_MODES) {
    let frame = createBondHabitat(seed, mode, food), birthEvents = 0, formations = 0, releases = 0, losses = 0;
    const founderPropensity = frame.propensity.get(1) ?? null;
    const frames: BondMetricFrame[] = [];
    for (;;) {
      const sample = metricFrame(frame); frames.push(sample);
      if (mode === 'off' && (frame.bonds.length || frame.formed.length)) throw new Error('Unexpected off-mode bond');
      birthEvents += frame.world.events.filter(e=>e.kind === 'birth').length;
      formations += frame.formed.length;
      for (const e of frame.broken) { if (e.reason === 'release') releases++; else losses++; }
      if (raw) await appendFile(raw, JSON.stringify({seed,food,mode,...sample,formed:frame.formed,broken:frame.broken,propensity:[...frame.propensity]})+'\n');
      if (frame.world.outcome !== 'running' || frame.world.generation === BOND_TRIAL_HORIZON) break;
      frame = stepBondHabitat(frame);
    }
    const {confirmedSplits, birthsByGeneration, ...metrics} = summarizeBondTransitions(frames);
    if (formations-releases-losses !== frame.bonds.length) throw new Error('Bond ledger mismatch');
    if (birthEvents !== birthsByGeneration.reduce((n,v)=>n+v.count,0)) throw new Error('Birth ledger mismatch');
    conditions.push({seed, food, mode, founderPropensity, reachedGeneration:frame.world.generation, formations, releases, losses, ...metrics, confirmedSplits:confirmedSplits.length, firstConfirmed:confirmedSplits[0] ?? null});
  }
  const summary = resolve(process.env.BOND_HABITAT_SUMMARY_OUT ?? 'research/bond-habitat-outcomes.json');
  await mkdir(dirname(summary),{recursive:true});
  await writeFile(summary, JSON.stringify({version:'lifepot-bonds-1',horizon:BOND_TRIAL_HORIZON,conditions},null,2)+'\n');
  console.log(`Measured ${conditions.length} conditions: ${summary}`);
}
