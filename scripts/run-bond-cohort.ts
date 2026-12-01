import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createBondHabitat, stepBondHabitat } from '../src/game/bond-habitat';
import { analyzeBondCohort, toCohortFrame, type CohortRow } from '../src/game/bond-cohort';

export const SEEDS=[11,29,47,83,101,137,173,211,251,307] as const;
export const FOODS=['scarce','rich'] as const;
export const MODES=['off','inherited','fixed'] as const;
export const HORIZON=180;
const fields=['reachedGeneration','totalBirths','trueBondFrames','maxBondedGroupSize','longestConsecutiveBondedGroupFrames','finalPopulation','survivedHorizon','finalBondedGroupCount','repeatedDescendantSplits','censoredSplitCandidates'];

export async function runBondCohort() {
  const oldPath=resolve(process.env.BOND_HABITAT_OLD_RECORDS ?? 'research/bond-habitat-outcomes.json');
  const old=JSON.parse(await readFile(oldPath,'utf8')) as {version:string;horizon:number;conditions:Array<Record<string,unknown>>};
  if(old.version!=='lifepot-bonds-1'||old.horizon!==HORIZON) throw new Error('Old records do not describe the frozen native rules and horizon');
  const rows:CohortRow[]=[]; let checked=0;
  for(const seed of SEEDS) for(const food of FOODS) for(const mode of MODES) {
    let frame=createBondHabitat(seed,mode,food); const frames=[];
    for(;;) {
      frames.push(toCohortFrame(frame));
      if(frame.world.outcome!=='running'||frame.world.generation===HORIZON) break;
      frame=stepBondHabitat(frame);
    }
    const analyzed=analyzeBondCohort(frames);
    const summary=analyzed.identitySummary;
    const prior=old.conditions.find(c=>c.seed===seed&&c.food===food&&c.mode===mode);
    if(!prior) throw new Error(`Missing old-record condition ${seed}/${food}/${mode}`);
    const observed: Record<string, unknown>={reachedGeneration:frame.world.generation,...summary,repeatedDescendantSplits:summary.repeatedDescendantSplits,censoredSplitCandidates:summary.censoredSplitCandidates};
    for(const key of fields) if(observed[key]!==prior[key]) throw new Error(`Old-record mismatch ${seed}/${food}/${mode} ${key}: ${String(observed[key])} != ${String(prior[key])}`);
    checked++;
    rows.push({seed,mode,food,groups:analyzed.groups,eligiblePairs:analyzed.eligiblePairs,concordant:analyzed.concordant,discordant:analyzed.discordant,ties:analyzed.ties,score:analyzed.score,solitaryAtEnrollment:analyzed.solitaryAtEnrollment,finalPopulation:analyzed.finalPopulation,enrollmentStatus:analyzed.enrollmentStatus});
  }
  if(rows.length!==60||checked!==60) throw new Error(`Incomplete panel: rows=${rows.length}, corroborated=${checked}`);
  const output=resolve(process.env.BOND_COHORT_OUT ?? 'research/bond-cohort-outcomes.json');
  await mkdir(dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify({rows},null,2)+'\n');
  const worlds=rows.map(r=>({seed:r.seed,food:r.food,mode:r.mode,groups:r.groups.length,eligiblePairs:r.eligiblePairs,concordant:r.concordant,discordant:r.discordant,ties:r.ties,score:r.score,solitaryAtEnrollment:r.solitaryAtEnrollment,finalPopulation:r.finalPopulation}));
  const unavailableEnrollments=rows.filter(r=>r.enrollmentStatus!=='observed').length;
  const estimable=worlds.filter(w=>w.score!==null), mean=estimable.length?estimable.reduce((s,w)=>s+w.score!,0)/estimable.length:null;
  const report=[
    '# Bond cohort outcomes', '',
    `The previous mean of -0.051724 is withdrawn as invalid; the corrected equal-weighted mean is ${mean===null?'unavailable':mean.toFixed(6)}. The earlier implementation required every original member to survive and rechecked daughters independently; this version follows reciprocal component successors and treats summarizeBondTransitions as canonical, joining on source focus, prior component size, split generation, and retained split focuses.`,
    'Generated from the frozen `BOND-COHORT-DESIGN.md` on `lifepot-bonds-1`; no engine rules changed. Ten seeds × two foods × three modes were run through generation 180 or native termination. All 60 world totals were checked against `bond-habitat-outcomes.json` before output.', '',
    `- Worlds: ${rows.length}; old-record corroborations: ${checked}; unavailable enrollment: ${unavailableEnrollments}.`,
    `- Estimable within-world contrasts: ${estimable.length}; unavailable worlds (no eligible pairs): ${worlds.length-estimable.length}.`,
    `- Equal-weighted mean score over estimable worlds: ${mean===null?'unavailable':mean.toFixed(6)}.`,
    `- Of ${rows.reduce((n,r)=>n+r.groups.length,0)} enrolled groups, ${rows.reduce((n,r)=>n+r.groups.filter(g=>g.viableDaughters>0).length,0)} had a first partition with confirmed viable daughters, yielding ${rows.reduce((n,r)=>n+r.groups.reduce((total,g)=>total+g.viableDaughters,0),0)} daughter pieces. Of the ${estimable.length} estimable worlds, the score was positive in ${estimable.filter(w=>w.score!>0).length}, negative in ${estimable.filter(w=>w.score!<0).length}, and zero in ${estimable.filter(w=>w.score===0).length}.`,
    '- Score is (concordant − discordant) / all eligible same-size, unequal-mean-propensity pairs; outcome ties remain in the denominator.',
    '- Group rows retain all generation-90 enrolled components and identity lists; status distinguishes follow-up/censoring. Solitary enrollment counts and final living population are separate.',
    '- The result is descriptive, not evidence of group-level selection, inherited group fitness, adaptation, or causality.', '',
    '## By world', '',
    '| Seed | Food | Mode | Enrolled groups | Eligible pairs | Concordant | Discordant | Ties | Score | Solitary | Final population | Enrollment |',
    '|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|',
    ...worlds.map(w=>`| ${w.seed} | ${w.food} | ${w.mode} | ${w.groups} | ${w.eligiblePairs} | ${w.concordant} | ${w.discordant} | ${w.ties} | ${w.score===null?'unavailable':w.score.toFixed(6)} | ${w.solitaryAtEnrollment??'unavailable'} | ${w.finalPopulation} | ${rows.find(r=>r.seed===w.seed&&r.food===w.food&&r.mode===w.mode)!.enrollmentStatus} |`),
    '', '## Interpretation', '',
    'Read each world as the independent descriptive unit. Fixed propensity and Off are controls for within-world trait variation and group presence, respectively; do not pool groups across worlds or compare founder propensities across seeds as randomized evidence. Food, local histories, shared ancestry, and chance remain plausible explanations.'
  ].join('\n')+'\n';
  await writeFile(resolve('research/BOND-COHORT-REPORT.md'),report);
  console.log(`Wrote ${rows.length} rows; corroborated ${checked}/60 worlds against prior native totals; estimable ${estimable.length}, unavailable ${worlds.length-estimable.length}; mean ${mean===null?'unavailable':mean.toFixed(6)}.`);
}
