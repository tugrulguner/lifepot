import { describe, expect, it } from 'vitest';
import { analyzeBondCohort, type CohortFrame } from './bond-cohort';
import { summarizeBondTransitions } from './bond-metrics';

const make=(generation:number,organisms:Array<[number,number]>,bonds:Array<[number,number]>,propensity:Record<number,number>={}):CohortFrame=>({
  generation,organisms:organisms.map(([id,parentId])=>({id,parentId})),bonds:bonds.map(([parent,daughter])=>({parent,daughter})),propensity:new Map(Object.entries(propensity).map(([id,value])=>[Number(id),value])),
});
const ids=(values:number[],parents:Record<number,number>={})=>values.map(id=>[id,parents[id]??0] as [number,number]);

describe('generation-90 bond cohort',()=>{
  it('accepts canonical split confirmation when daughters qualify on different generations',()=>{
    const frames=[];
    for(let g=80;g<=102;g++) {
      const organisms=ids([1,2,3,4]);
      if(g>=92) organisms.push([5,1]);
      if(g>=102) organisms.push([6,3]);
      const bonds:Array<[number,number]>=g<91?[[1,2],[2,3],[3,4]]:[[1,2],[3,4]];
      if(g>=92) bonds.push([1,5]);
      if(g>=102) bonds.push([3,6]);
      frames.push(make(g,organisms,bonds,{1:10,2:20,3:30,4:40}));
    }
    const summary=summarizeBondTransitions(frames);
    expect(summary.confirmedSplits).toHaveLength(1);
    expect(summary.confirmedSplits[0]).toMatchObject({splitGeneration:91,confirmedGeneration:102,priorGroupSize:4,sourceFocus:1,splitFocus:[1,3]});
    const result=analyzeBondCohort(frames);
    expect(result.groups[0]).toMatchObject({ids:[1,2,3,4],viableDaughters:2,status:'confirmed'});
  });

  it('follows a reciprocal successor after original-member turnover',()=>{
    const frames=[];
    for(let g=80;g<=103;g++) {
      let organisms=ids([1,2,3]);
      let bonds:Array<[number,number]>=g<91?[[1,2],[2,3]]:[[2,3],[2,4]];
      const parents:Record<number,number>={};
      if(g>=91){organisms=ids([2,3,4]);parents[4]=2;}
      if(g>=92){organisms.push([5,3]);parents[5]=3;bonds=[[2,4],[3,5]];}
      if(g>=93){organisms.push([6,2]);parents[6]=2;bonds.push([2,6]);}
      if(g>=94){organisms.push([7,3]);parents[7]=3;bonds.push([3,7]);}
      frames.push(make(g,organisms,bonds,{1:100,2:100,3:100}));
    }
    const summary=summarizeBondTransitions(frames);
    expect(summary.confirmedSplits.some(s=>s.sourceFocus===2&&s.splitGeneration===92)).toBe(true);
    const result=analyzeBondCohort(frames);
    expect(result.groups[0]).toMatchObject({ids:[1,2,3],status:'confirmed'});
  });

  it('credits a confirmed partition when another source member dies on the split transition',()=>{
    const frames=[];
    for(let g=80;g<=103;g++) {
      let organisms=ids([1,2,3,4,5]);
      const bonds:Array<[number,number]>=g<91?[[1,2],[2,3],[3,4],[4,5]]:[[1,2],[3,4]];
      if(g>=91) organisms=ids([1,2,3,4]);
      const parents:Record<number,number>={};
      if(g>=92){organisms.push([6,1]);parents[6]=1;bonds.push([1,6]);}
      if(g>=93){organisms.push([7,3]);parents[7]=3;bonds.push([3,7]);}
      frames.push(make(g,organisms,bonds,{1:10,2:10,3:10,4:10,5:10}));
    }
    const summary=summarizeBondTransitions(frames);
    expect(summary.confirmedSplits.some(s=>s.splitGeneration===91&&s.priorGroupSize===5&&s.sourceFocus===1&&s.splitFocus.join(',')==='1,3')).toBe(true);
    const result=analyzeBondCohort(frames);
    expect(result.groups[0]).toMatchObject({ids:[1,2,3,4,5],status:'confirmed',viableDaughters:2});
  });

  it('marks a split inside the final ten-frame window as pending at the horizon',()=>{
    const frames=[];
    for(let g=80;g<=180;g++) {
      const organisms=ids([1,2,3,4]);
      const bonds:Array<[number,number]>=g<180?[[1,2],[2,3],[3,4]]:[[1,2],[3,4]];
      frames.push(make(g,organisms,bonds,{1:10,2:10,3:10,4:10}));
    }
    const summary=summarizeBondTransitions(frames);
    expect(summary.confirmedSplits).toHaveLength(0);
    expect(summary.censoredSplitCandidates).toBe(1);
    expect(analyzeBondCohort(frames).groups[0].status).toBe('pending-at-horizon');
  });

  it('distinguishes long-pending candidates from invalidated late splits',()=>{
    for (const [split, lost, expected] of [[100,false,'pending-at-horizon'],[178,true,'unconfirmed']] as const) {
      const frames=Array.from({length:101},(_,i)=>{const gen=i+80;return make(gen,ids(lost&&gen>split?[1]:[1,2]),gen<split?[[1,2]]:[],{1:10,2:20});});
      expect(analyzeBondCohort(frames).groups[0].status).toBe(expected);
    }
  });

  it('reports pre-enrollment extinction as unavailable rather than throwing',()=>{
    const frames=Array.from({length:90},(_,g)=>make(g,[],[],{}));
    const result=analyzeBondCohort(frames);
    expect(result).toMatchObject({groups:[],enrollmentStatus:'unavailable-pre-enrollment-extinction',solitaryAtEnrollment:null,eligiblePairs:0,score:null});
  });

  it('counts output ties in the eligible-pair denominator, with solitary cells separate',()=>{
    const f=make(90,ids([1,2,3,4,5,6,7]),[[1,2],[3,4],[5,6]],{1:10,2:10,3:20,4:20,5:30,6:30});
    const result=analyzeBondCohort([f]);
    expect(result.groups.map(g=>g.ids)).toEqual([[1,2],[3,4],[5,6]]);
    expect(result.solitaryAtEnrollment).toBe(1);
    expect(result.eligiblePairs).toBe(3);
    expect(result.ties).toBe(3);
    expect(result.score).toBe(0);
  });

  it('returns unavailable with no same-size unequal-trait pairs',()=>{
    const f=make(90,ids([1,2,3,4]),[[1,2],[3,4]],{1:7,2:7,3:7,4:7});
    const result=analyzeBondCohort([f]);
    expect(result.eligiblePairs).toBe(0);
    expect(result.score).toBeNull();
  });
});
