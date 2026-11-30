"use client";
import { useEffect, useRef, useState } from 'react';
import { createBondHabitat, stepBondHabitat } from '@/game/bond-habitat';
import type { BondFrame } from '@/game/bond-contract';
import study from '../../research/bond-habitat-outcomes.json';
import styles from './BondStudy.module.css';

// A worked example, not a random or representative world: first qualifying inherited run in panel order.
const example = study.conditions.find(row => row.mode === 'inherited' && row.firstConfirmed);
const pauseForPaint = () => new Promise<void>(resolve => window.setTimeout(resolve, 0));
export default function BondStudy({currentIntent,onVisit}: {currentIntent:()=>number; onVisit:(frame:BondFrame,id:number)=>void}) {
  const [busy,setBusy] = useState(false), [error,setError] = useState('');
  const active = useRef(true);
  useEffect(() => {active.current = true; return () => {active.current = false;};},[]);
  const e = example?.firstConfirmed;
  async function visit(generation:number,id:number) {
    if (!example || busy) return;
    const started = currentIntent();
    const stillWanted = () => active.current && started === currentIntent();
    setBusy(true); setError('');
    try {
      let frame = createBondHabitat(example.seed,'inherited',example.food === 'rich'?'rich':'scarce');
      while (frame.world.generation < generation && frame.world.outcome === 'running') {
        frame = stepBondHabitat(frame);
        if (frame.world.generation % 12 === 0) {await pauseForPaint(); if (!stillWanted()) return;}
      }
      if (frame.world.generation !== generation || !frame.propensity.has(id)) throw new Error('Recorded focus unavailable');
      if (stillWanted()) onVisit(frame,id);
    } catch {if (stillWanted()) setError('This observation could not be reconstructed. Your current world is unchanged.');}
    finally {if (active.current) setBusy(false);}
  }
  return <section className={styles.study} aria-label="Fragment study"><h2>When does a split become more than a broken bond?</h2><p>Two cells can drift apart and never form another group. Here we asked more: did each separated piece stay bonded for ten generations and add a daughter of its own?</p>
    {example && e && <div className={styles.case}><h3>Follow one measured split</h3><p>Seed {example.seed} · {example.food} food · inherited attachment. This is the first qualifying example in the study, not a typical outcome. Each stop opens that world paused on the main board; you can step onward yourself.</p><div className={styles.stops}>
      <button disabled={busy} onClick={()=>visit(e.priorGeneration,e.sourceFocus)}>Before separation · Gen {e.priorGeneration}</button>
      <button disabled={busy} onClick={()=>visit(e.splitGeneration,e.splitFocus[0])}>Follow a detached piece · Gen {e.splitGeneration}</button>
      <button disabled={busy} onClick={()=>visit(e.confirmedGeneration,e.confirmedFocus[0])}>After both pieces grew · Gen {e.confirmedGeneration}</button></div>
      <span role="status">{busy?'Replaying the native world…':error}</span></div>}
    <details><summary>Compare the ten matched seeds</summary><p>Worlds with at least one growth-confirmed split / worlds where a confirmed daughter group itself later produced another qualifying split. Each row contains ten runs; these counts describe worlds, not cells.</p><table><thead><tr><th>Attachment</th><th>Food</th><th>Split</th><th>Repeat</th></tr></thead><tbody>{(['off','fixed','inherited'] as const).flatMap(mode=>(['scarce','rich'] as const).map(food=>{
      const rows=study.conditions.filter(r=>r.mode===mode && r.food===food);
      return <tr key={`${mode}-${food}`}><th scope="row">{mode}</th><td>{food}</td><td>{rows.filter(r=>r.confirmedSplits>0).length}/{rows.length}</td><td>{rows.filter(r=>r.repeatedDescendantSplits>0).length}/{rows.length}</td></tr>;
    }))}</tbody></table><p>Attachment at birth and bond release are rules we supplied. Group shapes and measured histories were not prescribed. Repetition also occurred with fixed attachment propensity: these observations do not establish selection for group reproduction.</p></details>
  </section>;
}
