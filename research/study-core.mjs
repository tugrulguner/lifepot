/** @typedef {{generation:number, locations:Map<number,number>, ids:Set<number>}} Frame */
/** @typedef {{organismId:Uint32Array, traits:Uint8Array, occupied:Uint8Array}} StateView */
/** @typedef {{kind:string,generation:number,parentId?:number,organismId:number,at:number}} Event */
/** @param {StateView} state @param {number} generation @returns {Frame} */
export function captureFrame(state, generation) {
  const locations = new Map();
  for (let i = 0; i < state.occupied.length; i++) if (state.occupied[i] && state.organismId[i]) locations.set(i, state.organismId[i]);
  return { generation, locations, ids: new Set(locations.values()) };
}
/** @param {Frame} previous @param {Frame} current */
export function overlap(previous, current) {
  const sameCell = [...previous.locations.keys()].filter(i => current.locations.has(i)).length;
  const retainedIds = [...previous.ids].filter(id => current.ids.has(id)).length;
  return { sameCell, retainedIds };
}
export function pairBirths(previousState, nextState, events) {
  const parentSlots = new Map();
  for (let i=0;i<previousState.occupied.length;i++) if(previousState.occupied[i] && previousState.organismId[i]) parentSlots.set(previousState.organismId[i],i);
  const result=[];
  for(const event of events) if(event.kind==='birth' && event.parentId!==undefined){
    const parentSlot=parentSlots.get(event.parentId), childSlot=event.at;
    const childMatches=nextState.occupied[childSlot] && nextState.organismId[childSlot]===event.organismId;
    if(parentSlot===undefined || !childMatches){result.push({generation:event.generation,parentId:event.parentId,organismId:event.organismId,parentSlot:parentSlot??null,childSlot,excluded:parentSlot===undefined?'parent_not_occupied_pre_step':'newborn_not_occupying_birth_slot_after_step'});continue;}
    const parentTraits=Array.from(previousState.traits.slice(parentSlot*5,parentSlot*5+5));
    const offspringTraits=Array.from(nextState.traits.slice(childSlot*5,childSlot*5+5));
    result.push({generation:event.generation,parentId:event.parentId,organismId:event.organismId,parentSlot,childSlot,parentTraits,offspringTraits,delta:offspringTraits.map((v,i)=>v-parentTraits[i]),excluded:null});
  }
  return result;
}
export function fateById(births, deaths, terminalIds, observedGeneration, horizon){
  const deathById=new Map(deaths.map(d=>[d.organismId,d]));
  return births.map(b=>({...b,fate:terminalIds.has(b.organismId)?'alive_at_observation_end':deathById.has(b.organismId)?'died_observed':observedGeneration>=horizon?'censored_unresolved_at_horizon':'censored_after_early_stop'}));
}
export function shuffleLocations(count, cellCount, rng){
  const a=Array.from({length:cellCount},(_,i)=>i);
  for(let i=a.length-1;i>0;i--){rng.value=(Math.imul(rng.value,1664525)+1013904223)>>>0;const j=rng.value%(i+1);[a[i],a[j]]=[a[j],a[i]];}
  return a.slice(0,count);
}
export function components(locations, width){
  const occupied=new Set(locations), seen=new Set(), groups=[];
  for(const start of occupied)if(!seen.has(start)){const q=[start], group=[];seen.add(start);while(q.length){const i=q.pop();group.push(i);const x=i%width,y=Math.floor(i/width), neighbors=[y*width+(x+1)%width,y*width+(x+width-1)%width,((y+1)%width)*width+x,((y+width-1)%width)*width+x];for(const n of neighbors)if(occupied.has(n)&&!seen.has(n)){seen.add(n);q.push(n);}}groups.push(group);}
  return groups;
}
