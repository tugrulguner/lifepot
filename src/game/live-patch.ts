import { GRID_SIZE, type SimulationState } from './world';
import { matchSpatialPatches, spatialComponents, type SpatialPatchFrame, type SpatialPatch } from './spatial-patch';

export type PatchWatch = {frame: SpatialPatchFrame; patch: SpatialPatch; originals: ReadonlySet<number>} | {notice: string};
function snapshot(state: SimulationState): SpatialPatchFrame {
  const organismAt = new Map<number, number>();
  state.organismId.forEach((id, i) => { if (state.guild[i] && id) organismAt.set(i, id); });
  return {generation: state.generation, width: GRID_SIZE, organismAt};
}
export function pickPatch(state: SimulationState, index: number): PatchWatch {
  const frame = snapshot(state);
  const patch = spatialComponents(frame).find(p => p.cells.includes(index));
  return patch ? {frame, patch, originals: new Set(patch.organismIds)} : {notice:'Empty cell. Select an occupied patch.'};
}
export function advanceWatch(watch: PatchWatch, state: SimulationState): PatchWatch {
  if ('notice' in watch || watch.frame.generation === state.generation) return watch;
  if (watch.frame.generation + 1 !== state.generation) return {notice:'Tracking ended: an intermediate generation was not observed.'};
  const frame = snapshot(state);
  const {links, patches} = matchSpatialPatches(watch.frame, frame);
  const edges = links.filter(l => l.from === watch.patch.id);
  if (edges.length === 1 && edges[0].status === 'continued') {
    const patch = patches.find(p => p.id === edges[0].to);
    if (patch) return {...watch, frame, patch};
  }
  const reason = edges.some(e=>e.status==='ambiguous') ? 'ambiguous match' : edges[0]?.status ?? 'lost';
  return {notice:`Tracking ended at generation ${state.generation}: ${reason}. Select another occupied patch.`};
}
