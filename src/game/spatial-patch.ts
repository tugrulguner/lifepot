/**
 * Pure visual-consumer contract for following connected occupied-cell patches.
 * Flat indices use a width × width torus. Occupancy is cell -> organism ID;
 * optional food stock is sampled independently. This module measures spatial
 * continuity and shared IDs separately; it assigns no biology or causal meaning.
 *
 * Frames must be adjacent generations. A link requires shared occupied sites OR
 * retained organism IDs (the latter permits a patch translated between samples).
 * Only a unique one-to-one link continues a track. All one-to-many links are
 * splits, many-to-one links merges, and many-to-many links ambiguous. No tie is
 * resolved by array order. Unmatched patches are new/lost.
 */
export type SpatialPatchFrame = { generation: number; width: number; organismAt: ReadonlyMap<number, number>; foodAt?: ReadonlyMap<number, number> };
export type SpatialPatch = { id: string; generation: number; cells: number[]; organismIds: number[]; foodTotal: number | null; foodMean: number | null };
export type SpatialPatchLink = { from: string; to: string; overlap: number; jaccard: number; sharedIds: number; status: "continued" | "split" | "merge" | "ambiguous" | "lost" | "new" };
export type SpatialPatchMatch = { patches: SpatialPatch[]; links: SpatialPatchLink[] };

export function spatialComponents(frame: SpatialPatchFrame): SpatialPatch[] {
  if (!Number.isInteger(frame.width) || frame.width < 1) throw new Error("width must be a positive integer");
  const occupied = new Set<number>();
  for (const [cell, id] of frame.organismAt) {
    if (Number.isInteger(cell) && cell >= 0 && cell < frame.width * frame.width && Number.isInteger(id) && id > 0) occupied.add(cell);
  }
  const patches: SpatialPatch[] = [];
  while (occupied.size > 0) {
    const start = Math.min(...occupied), queue = [start], cells: number[] = [];
    occupied.delete(start);
    for (let head = 0; head < queue.length; head++) {
      const cell = queue[head]; cells.push(cell);
      const x = cell % frame.width, y = Math.floor(cell / frame.width);
      const neighbors = [y * frame.width + (x + 1) % frame.width, y * frame.width + (x + frame.width - 1) % frame.width, ((y + 1) % frame.width) * frame.width + x, ((y + frame.width - 1) % frame.width) * frame.width + x];
      for (const neighbor of neighbors) if (occupied.delete(neighbor)) queue.push(neighbor);
    }
    cells.sort((a, b) => a - b);
    const organismIds = [...new Set(cells.map(cell => frame.organismAt.get(cell)!))].sort((a, b) => a - b);
    const food = frame.foodAt;
    const foodTotal = food && cells.every(cell => food.has(cell)) ? cells.reduce((sum, cell) => sum + food.get(cell)!, 0) : null;
    patches.push({ id: `${frame.generation}:${cells[0]}`, generation: frame.generation, cells, organismIds, foodTotal, foodMean: foodTotal === null ? null : foodTotal / cells.length });
  }
  return patches;
}

export function matchSpatialPatches(previous: SpatialPatchFrame, current: SpatialPatchFrame): SpatialPatchMatch {
  if (previous.width !== current.width) throw new Error("frame widths must match");
  if (current.generation !== previous.generation + 1) throw new Error("frames must be from adjacent generations");
  const before = spatialComponents(previous), after = spatialComponents(current);
  const overlaps = before.map(a => after.map(b => {
    let count = 0; const cells = new Set(a.cells);
    for (const cell of b.cells) if (cells.has(cell)) count++;
    return count;
  }));
  const sharedIds = before.map(a => after.map(b => {
    const ids = new Set(a.organismIds); return b.organismIds.filter(id => ids.has(id)).length;
  }));
  const edges = before.map((_, i) => after.map((__, j) => overlaps[i][j] > 0 || sharedIds[i][j] > 0));
  const oldDegree = edges.map(row => row.filter(Boolean).length);
  const newDegree = after.map((_, j) => edges.filter(row => row[j]).length);
  const links: SpatialPatchLink[] = [];
  for (let i = 0; i < before.length; i++) {
    const targets = after.map((_, j) => j).filter(j => edges[i][j]);
    if (!targets.length) { links.push({ from: before[i].id, to: "", overlap: 0, jaccard: 0, sharedIds: 0, status: "lost" }); continue; }
    for (const j of targets) {
      const overlap = overlaps[i][j];
      let status: SpatialPatchLink["status"];
      if (oldDegree[i] > 1 && newDegree[j] > 1) status = "ambiguous";
      else if (oldDegree[i] > 1) status = "split";
      else if (newDegree[j] > 1) status = "merge";
      else status = "continued";
      const union = before[i].cells.length + after[j].cells.length - overlap;
      links.push({ from: before[i].id, to: after[j].id, overlap, jaccard: union ? overlap / union : 0, sharedIds: sharedIds[i][j], status });
    }
  }
  for (let j = 0; j < after.length; j++) if (newDegree[j] === 0) links.push({ from: "", to: after[j].id, overlap: 0, jaccard: 0, sharedIds: 0, status: "new" });
  return { patches: after, links };
}
