import type { DaughterBond } from './bond-contract';

/** Isolated cells are not bonded components. IDs, not lattice positions, define membership. */
export function largestStructure(edges: readonly DaughterBond[]): {size:number; focus:number|null} {
  const neighbors = new Map<number, number[]>();
  for (const { parent, daughter } of edges) {
    if (!neighbors.has(parent)) neighbors.set(parent, []);
    if (!neighbors.has(daughter)) neighbors.set(daughter, []);
    neighbors.get(parent)!.push(daughter);
    neighbors.get(daughter)!.push(parent);
  }
  let largest = 0;
  let focus:number|null=null;
  const seen = new Set<number>();
  for (const id of neighbors.keys()) {
    if (seen.has(id)) continue;
    const pending = [id]; seen.add(id);
    for (let i = 0; i < pending.length; i++) {
      for (const other of neighbors.get(pending[i])!) {
        if (seen.has(other)) continue;
        pending.push(other); seen.add(other);
      }
    }
    if (pending.length > largest) {largest=pending.length; focus=id;}
  }
  return {size:largest, focus};
}

export function largestBondedComponent(edges: readonly DaughterBond[]): number {
  return largestStructure(edges).size;
}
