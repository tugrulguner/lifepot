import type { BondFrame, BondMode, BondFood } from './bond-contract';
import { summarizeBondTransitions, type BondMetricSummary, type BondMetricFrame } from './bond-metrics';

export type CohortGroup = {
  ids: number[];
  meanPropensity: number;
  size: number;
  viableDaughters: number;
  status: string;
};
export type CohortRow = {
  seed: number; mode: BondMode; food: BondFood; groups: CohortGroup[];
  eligiblePairs: number; concordant: number; discordant: number; ties: number;
  score: number | null; solitaryAtEnrollment: number | null; finalPopulation: number;
  enrollmentStatus: 'observed' | 'unavailable-pre-enrollment-extinction';
};
export type CohortFrame = BondMetricFrame & { propensity: ReadonlyMap<number, number> };
type Component = Set<number>;
type SplitObservation = { generation:number; source:Component; splitFocus:number[] };

function components(frame:CohortFrame):{all:Component[];byId:Map<number,Component>} {
  const adjacency=new Map(frame.organisms.map(({id})=>[id,new Set<number>()]));
  for(const {parent,daughter} of frame.bonds) if(adjacency.has(parent)&&adjacency.has(daughter)&&parent!==daughter) {
    adjacency.get(parent)!.add(daughter); adjacency.get(daughter)!.add(parent);
  }
  const todo=new Set(adjacency.keys()),all:Component[]=[],byId=new Map<number,Component>();
  while(todo.size) {
    const first=todo.values().next().value as number,component=new Set<number>(),stack=[first]; todo.delete(first);
    while(stack.length) {
      const id=stack.pop()!; component.add(id); byId.set(id,component);
      for(const n of adjacency.get(id)!) if(todo.delete(n)) stack.push(n);
    }
    all.push(component);
  }
  return {all,byId};
}
function minimum(ids:Iterable<number>):number { let min=Infinity; for(const id of ids) if(id<min) min=id; return min; }
function sorted(values:readonly number[]):number[] { return [...values].sort((a,b)=>a-b); }
function matchesConfirmedSplit(observed:SplitObservation,candidate:BondMetricSummary['confirmedSplits'][number]):boolean {
  return candidate.splitGeneration===observed.generation && candidate.sourceFocus===minimum(observed.source) &&
    candidate.priorGroupSize===observed.source.size && sorted(candidate.splitFocus).join(',')===sorted(observed.splitFocus).join(',');
}

/** Analyze generation-90 enrollment using #126's canonical split confirmations. */
export function analyzeBondCohort(frames:readonly CohortFrame[]) {
  const censored=new Map<string,'end'|'gap'>();
  const identitySummary=summarizeBondTransitions(frames,{onCensored:(gen,id,reason)=>{censored.set(`${gen}:${id}`,reason);}});
  const enrollment=frames.findIndex(f=>f.generation===90),finalFrame=frames.at(-1);
  if(!finalFrame) throw new Error('Cannot analyze an empty frame sequence');
  if(enrollment<0 && (finalFrame.generation>=90 || finalFrame.organisms.length)) throw new Error('Missing enrollment frame in non-extinct trajectory');
  if(enrollment<0) return {
    groups:[] as CohortGroup[],eligiblePairs:0,concordant:0,discordant:0,ties:0,score:null,
    solitaryAtEnrollment:null,enrollmentStatus:'unavailable-pre-enrollment-extinction' as const,
    finalPopulation:finalFrame.organisms.length,identitySummary,
  };
  const enrolled=frames[enrollment],initial=components(enrolled),groups:CohortGroup[]=[],tracked=new Map<CohortGroup,Component>();
  for(const component of initial.all) if(component.size>=2) {
    const ids=[...component].sort((a,b)=>a-b),values=ids.map(id=>enrolled.propensity.get(id)).filter((v):v is number=>v!==undefined);
    if(values.length!==ids.length) throw new Error('Enrolled bonded organism lacks attachment propensity');
    const group={ids,meanPropensity:values.reduce((a,b)=>a+b,0)/values.length,size:ids.length,viableDaughters:0,status:'following'};
    groups.push(group); tracked.set(group,component);
  }
  const solitaryAtEnrollment=initial.all.filter(c=>c.size===1).length,splits=new Map<CohortGroup,SplitObservation>();
  let priorComponents=initial.all;
  for(let fi=enrollment+1;fi<frames.length;fi++) {
    const priorFrame=frames[fi-1],frame=frames[fi],current=components(frame),consecutive=frame.generation===priorFrame.generation+1;
    if(!consecutive) { for(const g of groups) if(g.status==='following') g.status='censored-gap'; priorComponents=current.all; continue; }
    // Index reciprocal component transitions once per generation, not once per cohort.
    const from=new Map<Component,Set<Component>>(),to=new Map<Component,Set<Component>>();
    for(const old of priorComponents) for(const id of old) {
      const next=current.byId.get(id); if(!next) continue;
      let targets=from.get(old); if(!targets) from.set(old,targets=new Set()); targets.add(next);
      let sources=to.get(next); if(!sources) to.set(next,sources=new Set()); sources.add(old);
    }
    for(const g of groups) {
      if(g.status!=='following') continue;
      const old=tracked.get(g)!,targets=from.get(old);
      if(!targets?.size) { g.status='lost'; continue; }
      if(targets.size>1) {
        const splitFocus:number[]=[];
        for(const next of targets) {
          let focus=Infinity;
          for(const id of old) if(current.byId.get(id)===next&&id<focus) focus=id;
          if(Number.isFinite(focus)) splitFocus.push(focus);
        }
        splits.set(g,{generation:frame.generation,source:old,splitFocus:splitFocus.sort((a,b)=>a-b)});
        g.status='partition-observed'; continue;
      }
      const next=targets.values().next().value as Component,sources=to.get(next);
      if(sources?.size!==1||!sources.has(old)) { g.status='fused'; continue; }
      if(next.size<2) { g.status='dissolved'; continue; }
      tracked.set(g,next);
    }
    priorComponents=current.all;
  }
  for(const g of groups) {
    const split=splits.get(g);
    if(!split) { if(g.status==='following') g.status=finalFrame.generation>=180?'horizon':'terminated'; continue; }
    const matches=identitySummary.confirmedSplits.filter(candidate=>matchesConfirmedSplit(split,candidate));
    if(matches.length===1) {
      // #126 has already evaluated exact candidate lineage, bonded growth and persistence.
      g.viableDaughters=matches[0].daughterSizes.length; g.status='confirmed';
    } else {
      const reason=censored.get(`${split.generation}:${minimum(split.source)}`);
      g.status=reason==='gap'?'censored-gap':reason==='end'&&finalFrame.generation===180?'pending-at-horizon':reason==='end'?'terminated':'unconfirmed';
    }
  }
  let eligiblePairs=0,concordant=0,discordant=0,ties=0;
  for(let i=0;i<groups.length;i++) for(let j=i+1;j<groups.length;j++) {
    const a=groups[i],b=groups[j]; if(a.size!==b.size||a.meanPropensity===b.meanPropensity) continue;
    eligiblePairs++; const direction=Math.sign(a.meanPropensity-b.meanPropensity),outcome=Math.sign(a.viableDaughters-b.viableDaughters);
    if(!outcome) ties++; else if(direction===outcome) concordant++; else discordant++;
  }
  return {groups,eligiblePairs,concordant,discordant,ties,score:eligiblePairs?(concordant-discordant)/eligiblePairs:null,solitaryAtEnrollment,enrollmentStatus:'observed' as const,finalPopulation:finalFrame.organisms.length,identitySummary};
}

export function toCohortFrame(frame:BondFrame):CohortFrame {
  const organisms:CohortFrame['organisms'][number][]=[];
  for(let i=0;i<frame.world.organismId.length;i++) if(frame.world.guild[i]&&frame.world.organismId[i]) organisms.push({id:frame.world.organismId[i],parentId:frame.world.parentId[i]});
  return {generation:frame.world.generation,organisms,bonds:frame.bonds.map(({parent,daughter})=>({parent,daughter})),propensity:frame.propensity};
}
